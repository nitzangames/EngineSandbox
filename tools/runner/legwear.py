"""Layered legwear over the fitted inseam. Dimensions are in the source leg frame."""

import numpy as np
from jacket import ink, shell, trim
from mesh import along, ease, mix, patch, rgb, vec
from numpy import cos, pi, sin
from portrait import skin_tone
from style import look, mascot, name

cream = rgb('fff4e2')


def cut(h, t, base, folds, color):
    if mascot:
        from mascot_limbs import leggings
        return leggings(h, t, color)
    if look:
        from wardrobe import trouser_cut

        return trouser_cut(h, t, base, folds, color)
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

        leg_details(side, band, rig, trousers)
        return
    if name == 'hana':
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
