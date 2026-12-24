"""Layered legwear over the fitted inseam. Dimensions are in the source leg frame."""

import numpy as np
from jacket import ink, shell, trim
from mesh import along, cord, ease, mix, patch, rgb, vec
from numpy import cos, pi, sin
from portrait import skin_tone
from scipy.interpolate import LinearNDInterpolator
from style import look, mascot, name

cream = rgb('fff4e2')
tan = rgb('ad6533')


def cut(h, t, base, folds, color):
    if mascot:
        from mascot_limbs import leggings
        return leggings(h, t, color)
    if look:
        from wardrobe import trouser_cut

        return trouser_cut(h, t, base, folds, color)
    if name == 'soren':
        return base + folds + 5 * ease(h, 215, 295), color
    if name == 'jules':
        # Calf muscle, patella, and a loose mesh short from the knee up.
        r = np.interp(
            h, [159, 230, 316, 370, 424, 466, 497, 514, 546, 680], [44, 49, 66, 71, 61, 59, 67, 72, 86, 85]
        )
        r += folds * 0.45 * ease(h, 510, 565)
        color = mix(skin_tone, ink, ease(h, 510, 553))
        color = mix(cream, color, ease(h, 281, 308))
        return r, color
    # Flatlock leggings are close fitted below the hip.
    r = np.interp(h, [159, 208, 269, 363, 429, 475, 510, 579, 680], [43, 42, 49, 62, 59, 63, 64, 72, 86])
    r += folds * 0.18
    outer = abs(t - pi / 2)
    if name == 'mira':
        color = mix(color, shell, ease(outer, 0.41, 0.19) * ease(h, 217, 380))
        color = mix(color, trim, ease(outer, 0.14, 0.02) * ease(h, 368, 478))
        color = mix(color, ink, ease(h, 632, 690))
    else:
        # Violet knee panels.
        y = h + 28 * cos(2 * t)
        color = mix(color, rgb('6a418a'), ease(y, 431, 465) * ease(y, 643, 620))
        color = mix(color, rgb('8454a5'), ease(abs(y - 594), 62, 13))
    return r, color


def layers(side, calf, rig, trousers):
    t = along(-pi, pi, 29)

    def band(rows, color, bone=calf, split=0):
        h, r = np.array(rows).T[:, :, None]
        h = h + split * ease(sin(t) * side, 0.63, 1)
        cx = np.interp(h, [166, 332, 480], [101, 94, 92])
        cz = np.interp(h, [160, 300, 480], [-9, -10, 3])
        # Leave room between the legs on the inside of wide short hems.
        x = cx * side + r * sin(t)
        x += side * np.maximum(0, 6 - x * side)
        patch(vec(x, h, cz + r * 1.06 * cos(t)), color, bone)

    if mascot:
        from mascot_limbs import gaiters
        gaiters(band, rig)
        return
    if look:
        from wardrobe import leg_details

        leg_details(side, band, rig)
        return
    if name == 'soren':
        # Leather ankle boots, laced above the foot, turned-up denim.
        band([(89, 43), (118, 49), (158, 55), (215, 61), (222, 57)], tan)
        band([(171, 62), (192, 69), (222, 75), (241, 76), (248, 63)], '557899')
        band([(181, 68), (187, 69)], 'c19c73')
        band([(136, 56), (156, 57)], '572f28')
        # Reinforced patch pockets, with a contrasting row of topstitching.
        u = along(-1, 1, 13)
        v = along(0, 1, 10)[:, None]
        y = 748 + 123 * v + 23 * abs(u) * (1 - v) + 9 * u
        # Fit the stitches to the rear surface before the seat is widened.
        rear = trousers[(trousers[:, 2] < -45) & (trousers[:, 1] > 670)]
        depth = LinearNDInterpolator(rear[:, :2], rear[:, 2])
        x = side * (89 + 54 * u)
        q = vec(x, y, depth(x, y) - 5 - 3 * sin(pi * v))
        patch(q, '35577f', rig, flip=side > 0)
        for edge in (q[1], q[-2], q[:, 1], q[:, -2]):
            cord(edge, 1.8, 'd79d59', rig, n=5)

    elif name == 'hana':
        band([(86, 39), (116, 49), (189, 57)], '583578')
        band(
            [
                (151, 44),
                (167, 57),
                (196, 68),
                (218, 62),
                (240, 73),
                (269, 66),
                (282, 68),
                (296, 56),
                (296, 44),
            ],
            cream,
        )
        for y, c in [(168, 'c4b4e6'), (252, 'b079d9'), (269, 'ed7598')]:
            band([(y, 72 if y > 200 else 63), (y + 11, 72 if y > 200 else 63)], c)
    elif name == 'mira':
        band([(121, 37), (155, 45), (190, 46), (195, 40)], ink)
        band([(162, 46), (172, 46)], trim)
        # Split running shorts over full tights.
        band([(632, 75), (636, 92), (660, 94), (714, 89), (750, 74)], ink, rig, 34)
        band([(640, 94), (654, 96)], '42d4ba', rig, 34)
        band([(655, 96), (661, 96)], trim, rig, 34)
    elif name == 'jules':
        band([(94, 43), (138, 50), (200, 53), (270, 62), (291, 68), (309, 69), (313, 50)], cream)
        band([(87, 43), (108, 52), (143, 57), (163, 58), (166, 49)], ink)
        band([(246, 62), (258, 64)], ink)
        band([(268, 65), (281, 68)], shell)
        band([(501, 63), (501, 97), (517, 101), (584, 97), (675, 90), (731, 70)], ink, rig)
        band([(511, 102), (526, 102)], shell, rig)
        band([(532, 102), (541, 102)], cream, rig)
        # Long side inset on each leg.
        h = np.array([545, 566, 592, 628, 675, 704, 732, 760, 798])[:, None]
        r = np.array([105, 103, 101, 99, 95, 93, 96, 100, 105])[:, None]
        a = along(-0.14, 0.14, 5)
        q = vec(side * (92 + r * cos(a)), h, 4 + r * sin(a))
        patch(q, shell, rig, flip=side > 0)
