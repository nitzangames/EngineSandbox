"""Sleeve, glove, boot and trouser cuts for sculpted costumes."""

import numpy as np
from jacket import ink, shell, trim, web
from mascot_shapes import white
from mesh import along, ease, mix, patch, profile, rgb
from numpy import pi, sin
from style import kit, mascot, name

light = kit.shoulder
shade = kit.seam


def sleeve(s, tube, rig):
    t = along(-pi / 2, 1.5 * pi, 33)

    def layer(rows, col, ripple=0):
        h, r = np.array(rows).T
        if len(h) > 6:
            h = np.unique(np.r_[h, along(h[0], h[-1], 36)])
            r = profile(rows, h)[0]
        q = tube(h[:, None], t, r[:, None], ripple)
        patch(q, col, rig, flip=s > 0, ao=0.76)

    kind = mascot.sleeves
    hue = {
        'chef': ink,
        'boxer': shell,
        'diver': ink,
        'parade': shade,
        'diner': shell,
        'scoop': shade,
        'metal': ink,
        'puff': shell,
        'fringe': shade,
        'punk': shell,
        'cactus': shell,
    }[kind]
    if name == 'splash':
        hue = shell
    layer(
        [
            (-81, 0),
            (-47, 58),
            (-9, 76),
            (65, 79),
            (136, 72),
            (224, 60),
            (293, 53),
            (334, 57),
            (374, 62),
            (422, 56),
            (495, 41),
            (530, 36),
            (539, 29),
        ],
        hue,
        0.16,
    )
    if kind in ('boxer', 'punk', 'diver', 'cactus'):
        layer([(184, 62), (194, 71), (222, 68), (224, 56)], trim if kind != 'punk' else light)
        layer([(198, 72), (207, 71)], white if kind != 'cactus' else shade)
        if kind == 'boxer':
            layer([(331, 52), (348, 72), (406, 75), (495, 51), (511, 37)], white, 0.38)
            for i in range(4):
                layer([(360 + i * 21, 77 - i * 3), (368 + i * 21, 77 - i * 3)], trim)
        elif kind == 'cactus':
            for i in range(6):
                a = along(i * pi / 3 - 0.075, i * pi / 3 + 0.075, 4)
                h = along(14, 179, 13)[:, None]
                patch(tube(h, a, 80 - 0.08 * (h - 47)), light, rig, flip=s > 0)
        else:
            layer([(377, 59), (390, 74), (487, 64), (508, 45)], ink)
            for i in [398, 467]:
                layer([(i, 76 - (i - 398) * 0.11), (i + 10, 75 - (i - 398) * 0.11)], trim)
    if kind in ('chef', 'parade', 'diner', 'puff'):
        end = 229 if kind in ('chef', 'diner') else 468
        col = light if kind in ('chef', 'diner') else shell
        if name in ('hotdog', 'mochi'):
            col = white
        layer(
            [
                (-68, 38),
                (-32, 83),
                (42, 94),
                (124, 92),
                (175, 84),
                (end - 26, 81),
                (end - 8, 84),
                (end, 74),
                (end + 1, 46),
            ],
            col,
            0.51,
        )
        for i in [end - 48, end - 24]:
            layer([(i, 86), (i + 12, 86)], shell if kind == 'diner' else trim)
        if kind == 'parade':
            layer([(3, 77), (46, 99), (98, 99), (101, 78)], shade)
            layer([(85, 101), (98, 101)], trim)
    if kind in ('scoop', 'metal', 'fringe'):
        for i, col in enumerate([shell, light, trim] if kind == 'fringe' else [shell]):
            h = i * 76
            layer(
                [(-58 + h, 44), (-21 + h, 86), (48 + h, 104), (101 + h, 103), (137 + h, 87), (146 + h, 55)],
                col,
            )
            layer([(108 + h, 104), (123 + h, 98)], light if kind != 'fringe' else white)
        if kind == 'metal':
            for i in range(5):
                layer(
                    [
                        (145 + 31 * i, 65),
                        (155 + 31 * i, 77 - i * 4),
                        (166 + 31 * i, 76 - i * 4),
                        (171 + 31 * i, 58 - i * 3),
                    ],
                    web,
                )
            layer([(326, 48), (343, 83), (379, 82), (479, 59), (491, 41)], light)
            layer([(352, 85), (372, 85)], trim)
        else:
            for i in range(3):
                layer(
                    [
                        (337 + i * 45, 54),
                        (355 + i * 45, 68 - i * 4),
                        (373 + i * 45, 68 - i * 4),
                        (388 + i * 45, 49 - i * 4),
                    ],
                    (light, shell, trim)[i],
                )
    layer([(474, 41), (485, 56), (507, 54), (542, 43), (550, 40), (550, 28)], web)
    layer([(499, 57), (513, 55)], trim)


def leggings(h, t, color):
    r = np.interp(h, [159, 206, 270, 350, 417, 461, 503, 570, 680], [43, 43, 49, 64, 58, 53, 61, 70, 82])
    if mascot.legs in ('wrap', 'mech', 'lace'):
        color = mix(color, shell, 0.86 * ease(abs(t - pi / 2), 0.31, 0.13) * ease(h, 390, 520))
    if mascot.legs == 'socks':
        color = mix(color, rgb(white), ease(h, 375, 335))
    if mascot.legs in ('socks', 'lace'):
        color = mix(color, rgb(kit.pants), ease(h, 605, 638))
    return r + 1.1 * sin(h * 0.08 + 3 * t), color


def gaiters(band, rig):
    kind = mascot.legs
    if kind in ('lace', 'socks'):
        band(
            [(139, 41), (150, 52), (214, 50), (323, 65), (364, 70), (377, 69), (381, 54)],
            white if kind == 'socks' else ink,
        )
        for y, c in [(302, trim), (334, shell), (355, shell)]:
            r = 66 + (y - 302) * 0.1
            band([(y, r), (y + 12, r + 1)], c)
        band([(588, 74), (598, 92), (659, 96), (715, 91), (735, 70)], kit.pants, rig, 20)
        band([(601, 94), (615, 94)], trim, rig, 20)
        band([(621, 94), (628, 94)], white, rig, 20)
    elif kind == 'mech':
        band([(140, 43), (168, 63), (265, 74), (339, 80), (380, 78), (392, 60)], light)
        band([(186, 67), (217, 72)], shade)
        band([(347, 82), (374, 81)], shell)
        band([(412, 50), (444, 74), (491, 74), (520, 57)], shade, rig, 14)
        band([(451, 76), (480, 76)], trim, rig, 14)
    elif kind == 'boots':
        hue = shell if name == 'ribbit' else shade
        band([(136, 40), (156, 63), (208, 62), (340, 77), (399, 78), (410, 64)], hue)
        band([(361, 81), (373, 86), (406, 85), (419, 80), (418, 54)], web)
        band([(369, 86), (381, 88)], trim)
        band([(179, 64), (195, 65)], trim)
    else:
        band([(139, 42), (162, 55), (202, 52), (346, 68), (386, 67), (397, 55)], web)
        for i in range(5):
            y = 174 + 41 * i
            r = 60 + i * 4
            band(
                [(y, r - 10), (y + 9, r), (y + 34, r - 1), (y + 40, r - 12)],
                [shell, trim, light, shade, shell][i]
                if kind == 'fiesta'
                else (trim if i in (0, 4) else shell),
                split=13,
            )
        if kind == 'fiesta':
            for i, col in enumerate([light, trim, shell]):
                y = 540 + 70 * i
                band([(y, 69), (y, 92), (y + 58, 90), (y + 92, 73)], col, rig, 24)
