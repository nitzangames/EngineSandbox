"""Sculpted hair, headgear and facial hair, in the shared head frame."""

import numpy as np
from hair import cap, light, sweep
from mesh import along, cord, ease, mix, oval, patch, pieces, rgb, rings, vec
from numpy import cos, pi, sin
from portrait import face, gold, hair
from style import kit, look, name

shell, trim, contrast, ink, web = map(rgb, (kit.shell, kit.accent, kit.shoulder, kit.ink, kit.web))
cream = rgb('ffebc2')
head = 'head'


def beard():
    style = look.facial_hair
    if style in ('full', 'walrus', 'trim', 'handlebar'):
        for s in (-1, 1):
            u = along(0, 1, 19)
            x = s * (2 + 42 * u)
            y = 1597 - 11 * u**2 + 2 * sin(pi * u)
            if style == 'handlebar':
                y += 11 * u**5
            z = face(x, y) + 3 + 7 * u**4
            cord(
                vec(x, y, z),
                np.interp(u, [0, 0.22, 0.6, 1], [3, 9, 8, 0.5])
                * (1.4 if style == 'walrus' else 0.65 if style == 'trim' else 1),
                mix(hair, light, 0.18),
                head,
            )
    if style in ('full', 'walrus'):
        for i, x in enumerate(along(-0.94, 0.94, 15)):
            a = x * 1.18
            path = vec(
                sin(a) * np.array([70, 66, 52, 42]),
                np.array([1579, 1562, 1542, 1528]) + x * x * 31,
                [0, -4, -4, -8] + cos(a) * np.array([87, 104, 103, 94]),
            )
            sweep(path, [2, 12, 13, 0.2], 0.14 + 0.09 * cos(i * 2), [cos(a), 0, -sin(a)], 0.63, 7, 10)


def fringe(flip=1, short=False):
    for i in range(8):
        j = i * 8
        q = np.array(
            [
                [-53 + j * 0.28, 1715 + j * 0.69, 65 - j],
                [-24, 1724 + j, 95 - j * 0.9],
                [22, 1715 + j * 1.05, 100 - j],
                [64, 1690 + j, 78 - j],
                [82, 1658 + j, 47 - j * 0.74],
            ]
        )
        q[-1, 1] += 25 if short else -25
        q[:, 0] *= flip
        sweep(q, [3, 16, 18, 15, 0.7], 0.12 + 0.065 * i, [0, 1, -1], 0.67, 9, 15)


def crop(kind):
    # Distinct sweeps over the fade, from short quills to a narrow fan.
    for i, t in enumerate(along(-1, 1, 15)):
        if kind == 'crest':
            path = [(0, 1701, 86 * t), (2, 1740, 105 * t), (13, 1772, 109 * t - 6), (3, 1802, 111 * t - 29)]
        elif kind == 'spike':
            path = [
                (48 * t, 1723, 19),
                (66 * t, 1750, 53),
                (81 * t, 1762 - 32 * t * t, 73),
                (113 * t, 1767 - 49 * t * t + 18 * sin(5 * i), 90),
            ]
        elif kind == 'salt':
            path = [
                (5, 1741, -98 * t),
                (-47, 1764, -89 * t),
                (-72, 1741 - 12 * t, 14 - 71 * t),
                (-92 + 12 * sin(4 * i), 1700 + 19 * cos(2 * i), 8 - 72 * t),
            ]
        else:
            path = [
                (61 * t - 16, 1712, 78 - 15 * t * t),
                (63 * t, 1763 - 25 * t * t, 64),
                (69 * t + 13, 1778 - 22 * t * t, 14),
                (56 * t + 18, 1758 - 12 * t * t, -57),
                (52 * t, 1700, -100),
            ]
        r = [2, 17, 18, 0.35] if len(path) == 4 else [4, 15, 17, 14, 0.5]
        sweep(
            path,
            r,
            0.26 + 0.2 * sin(3 * i) + (0.2 if kind != 'crest' else 0.08),
            [1, 0, 0.1] if kind in ('crest', 'slick') else [0, 0, 1],
            0.78,
            9,
            14,
        )


def braids(style):
    for s in (-1, 1):
        if style == 'pair':
            for i in range(3):
                t = along(0, 1, 34)
                a = t * 22 + i * 2 * pi / 3
                q = vec(
                    s * (68 + 22 * sin(pi * t) + 10 * cos(a)),
                    1699 - 177 * t + 5 * sin(a),
                    -35 - 17 * t + 11 * sin(a),
                )
                cord(q, 12 - 5 * t, mix(hair, light, 0.16 + 0.13 * i), head, n=7)
            oval([s * 69, 1537, -52], [19, 9, 18], trim, head)
        elif style == 'crown':
            for j in range(10):
                a = along(0, pi, 16)
                y = 1699 + 8 * j - 19 * sin(a) + 11 * cos(a)
                scale = 1 - (j / 13) ** 2 * 0.59
                path = vec(s * 90 * scale * sin(a), y, -10 + 105 * scale * cos(a))
                cord(path, 8.8, mix(hair, light, 0.17 + 0.12 * (j % 2)), head, n=7, ref_axis=(0, 1, 0))
            cord(
                [(s * 79, 1681, 44), (s * 96, 1644, 23), (s * 100, 1605, 18), (s * 88, 1577, 24)],
                [6, 8, 5, 1],
                hair,
                head,
                m=13,
            )
        else:
            for j in range(11 if s > 0 else 5):
                a = 0.23 + 0.27 * j if s > 0 else 1.68 + 0.28 * j
                h = 1542 + 19 * sin(j * 2.5)
                path = [
                    (-52, 1731, 41),
                    (s * 21, 1772, 46 * cos(a)),
                    (s * 75 * sin(a), 1731, 94 * cos(a)),
                    (s * 96 * sin(a), 1659, 99 * cos(a)),
                    (s * 103 * sin(a), h, -6 + 98 * cos(a)),
                ]
                if a < 0.91:
                    path[-2] = (81, 1690, 68)
                    path[-1] = (82, 1640 + 68 * a, 66)
                sweep(
                    path, [4, 14, 17, 14, 7], 0.12 + 0.15 * (j % 4), [cos(a), 0.12, -s * sin(a)], 0.85, 8, 17
                )
                if j % 3 == 1:
                    oval(path[-1], [8, 9, 9], gold, head, 8, 5)


def bun(cx, cy, cz, r, curly=False):
    center = np.array([cx, cy, cz])
    oval(center, [r * 0.98, r * 0.84, r], hair, head, 20, 11)
    if curly:
        for i in range(62):
            u = 1 - 2 * i / 62
            a = i * 2.4
            f = np.sqrt(1 - u * u)
            p = center + [r * sin(a) * f, r * 0.79 * u, r * cos(a) * f]
            oval(p, [15, 14, 16], mix(hair, light, 0.15 + 0.15 * sin(i * 3.1)), head, 9, 6)
    else:
        for i, a in enumerate(along(0, pi, 12)[:-1]):
            t = along(0, 2 * pi, 21)
            q = vec(sin(t) * cos(a), 0.84 * cos(t), sin(t) * sin(a))
            cord(
                center + r * q,
                9,
                mix(hair, light, 0.16 + 0.13 * (i % 2)),
                head,
                n=7,
                ref_axis=(-sin(a), 0, cos(a)),
            )


def hat():
    # Slightly turned brim. Return the underside to the sweatband.
    field = name == 'cleo'
    western = name == 'cole'
    cloth = rgb('c7914f') if field else rgb('4b2822') if western else ink
    t = along(-pi, pi, 57)
    w, d = (158, 173) if western else (142, 155)
    if field or western:
        r = np.array([0.56, 0.87, 0.985, 1.0, 0.99, 0.83, 0.55])[:, None]
        v = vec(
            w * r * sin(t),
            1703
            + np.array([-5, -5, -4, -1, 3, 4, 5])[:, None]
            + (44 if western else 14) * sin(t) ** 2 * r**3
            - (13 if field else 6) * cos(t) * r**3,
            -7 + d * r * cos(t),
        )
        patch(v, cloth, head)
        cord(v[3], 3.2, web, head, n=6, ref_axis=(0, 1, 0))
    else:
        a = along(-1.35, 1.35, 35)
        r = np.array([0, 0.88, 1, 0.97, 0.87, 0])[:, None]
        q = vec(
            (98 + 12 * r) * sin(a),
            1702 - 13 * r * cos(a) + np.array([-6, -6, -3, 1, 3, 3])[:, None],
            -11 + (109 + 61 * r) * cos(a),
        )
        patch(q, ink, head)
        cord(q[2], 2.6, trim, head, n=6, ref_axis=(0, 1, 0))
    if name != 'pippa':
        peak = 106 if name == 'finn' else 93
        rings(
            [
                (1694, 90, 107, -11),
                (1733, peak, peak + 12, -8),
                (1762, peak - 5, peak + 5, -8),
                (1785, 75, 83, -9),
                (1794, 22, 26, -8),
                (1794, 0, 0, -8),
            ],
            head,
            cream if name == 'finn' else cloth,
            48,
        )
    rings(
        [(1697, 92, 110, -10), (1701, 97, 113, -10), (1723, 99, 115, -10), (1727, 94, 109, -10)],
        head,
        web if name == 'pippa' else ink,
        48,
    )
    rings([(1702, 98, 114, -10), (1707, 99, 115, -10)], head, trim, 48)
    if name in ('finn', 'cole'):
        oval([0, 1726, 106], [17, 18, 5], gold, head, 16, 8)
        oval([0, 1726, 110], [10, 11, 4], ink, head)
        cord([(-6, 1725, 114), (0, 1721, 115), (6, 1726, 114)], 2, cream, head)


def knit():
    band = trim if name == 'otis' else web
    t = along(-pi, pi, 81)
    y, w, d = np.array(
        [(1679, 92, 109), (1704, 96, 111), (1744, 91, 103), (1770, 78, 91), (1790, 49, 55), (1795, 0, 0)]
    ).T[:, :, None]
    ribs = cos(t * 30) * ease(w, 0, 25)
    patch(
        vec((w + 2 * ribs) * sin(t), y - 12 * sin(t) ** 2 * ease(w, 0, 55), -11 + (d + 2 * ribs) * cos(t)),
        mix(band, ink, 0.085 * (ribs + 1)),
        head,
    )
    rings(
        [(1677, 91, 107, -10), (1680, 100, 116, -10), (1711, 101, 117, -10), (1716, 92, 106, -10)],
        head,
        band,
        48,
    )
    rings([(1688, 102, 118, -10), (1694, 102, 118, -10)], head, cream if name == 'tess' else shell, 48)
    oval([0, 1699, 108], [14, 16, 3], ink, head)
    oval([0, 1699, 111], [8, 9, 2], cream, head)


def headphones():
    t = along(-pi / 2, pi / 2, 41)
    cord(vec(102 * sin(t), 1641 + 151 * cos(t), -12), 11, ink, head, flat=1.9)
    for side in (-1, 1):
        for a, b, c in [(98, 40, ink), (110, 37, shell), (119, 28, trim), (122, 20, web)]:
            oval([side * a, 1632, -3], [12, b, b], c, head, 18, 10)
        oval([side * 134, 1632, -3], [3, 9, 9], contrast, head)


def goggles():
    rings([(1696, 94, 112, -9), (1715, 95, 113, -9)], head, ink, 48)
    for s in (-1, 1):
        for z, w, c in [(92, 36, ink), (99, 31, trim), (103, 26, rgb('17456a')), (107, 22, rgb('377f96'))]:
            oval([s * 39, 1709, z], [w, w * 0.82, 10], c, head, 18, 9)
        oval([s * 39 - 8, 1717, 117], [6, 3, 1], cream, head, 8, 5)
    cord([[-10, 1709, 105], [0, 1712, 111], [10, 1709, 105]], 5, ink, head)


def sculpt():
    first = len(pieces)
    if name not in ('otis', 'bram', 'tess', 'rafi', 'hugo'):
        cap(1637, 1587, 26)
    beard()
    if name in ('cleo', 'cole', 'finn', 'pippa'):
        hat()
        if name == 'pippa':
            bun(0, 1683, -110, 41)
        if name == 'cleo':
            for s in (-1, 1):
                for j in range(5):
                    sweep(
                        [
                            (s * 65, 1699, 32 - j * 24),
                            (s * 83, 1632, 24 - j * 23),
                            (s * 88, 1579, 21 - j * 23),
                            (s * 65, 1546, 36 - j * 25),
                        ],
                        [9, 17, 15, 0.2],
                        0.24 + 0.12 * (j % 2),
                        [0, 0, 1],
                        0.85,
                        8,
                        12,
                    )
    elif name == 'vega':
        crop('slick')
        sweep(
            [(-56, 1732, 58), (-30, 1724, 95), (35, 1703, 97), (70, 1660, 66)],
            [7, 15, 10, 0.4],
            0.7,
            [0, 1, -1],
        )
    elif name in ('otis', 'tess'):
        knit()
        if name == 'tess':
            headphones()
    elif name == 'nia':
        bun(-14, 1710, -75, 69, True)
        rings([(1680, 84, 103, -10), (1691, 96, 117, -10), (1708, 94, 113, -10)], head, trim, 40)
    elif name == 'ren':
        bun(0, 1740, -99, 43)
        for s in (-1, 1):
            sweep(
                [(0, 1767, 49), (s * 47, 1730, 83), (s * 67, 1684, 72), (s * 59, 1631, 72)],
                [7, 14, 7, 0.3],
                0.18,
                [1, 0, 0],
            )
    elif name == 'dax':
        crop('crest')
        headphones()
    elif name == 'inez':
        bun(-54, 1631, -91, 48)
        fringe(-1, True)
        for t in along(0, 2 * pi, 8)[:-1]:
            oval([82 + 13 * cos(t), 1666 + 13 * sin(t), 39], [9, 11, 8], shell, head, 8, 5)
        oval([84, 1666, 47], [7, 7, 5], gold, head)
    elif name == 'lux':
        fringe()
        for i, a in enumerate(along(0.88, 4.98, 16)):
            drop = 1593 - 56 * cos(a - 0.9)
            sweep(
                [
                    (24, 1756, 14),
                    (90 * sin(a), 1692, 100 * cos(a) - 7),
                    (92 * sin(a), 1631, 105 * cos(a) - 5),
                    (97 * sin(a + 0.13), drop, 99 * cos(a - 0.2)),
                ],
                [8, 18, 18, 0.3],
                0.14 + 0.045 * (i % 7),
                [cos(a), 0, -sin(a)],
                0.75,
                8,
                13,
            )
        for s in [-1, 1]:
            cord([(s * 63, 1640, 64), (s * 54, 1630, 78), (s * 44, 1627, 86)], 2, trim, head)
    elif name in ('bram', 'hugo'):
        if name == 'hugo':
            rings(
                [
                    (1687, 91, 109, -10),
                    (1715, 94, 110, -10),
                    (1759, 78, 85, -8),
                    (1785, 42, 47, -9),
                    (1790, 0, 0, -10),
                ],
                head,
                shell,
                40,
            )
            for s in (-1, 1):
                oval([s * 87, 1645, -8], [17, 67, 48], shell, head, 16, 10)
                oval([s * 99, 1639, -6], [13, 34, 33], contrast, head, 16, 9)
        goggles()
    elif name == 'mei':
        braids('pair')
        for t in along(-1, 1, 11):
            sweep(
                [
                    (25 * t, 1762, 41),
                    (57 * t, 1738, 83 - 21 * t * t),
                    (66 * t, 1708, 99 - 25 * t * t),
                    (67 * t, 1683 + 12 * cos(5 * t), 98 - 27 * t * t),
                ],
                [8, 14, 11, 0.3],
                0.25,
                [1, 0, 0],
            )
    elif name == 'rafi':
        oval([0, 1715, -9], [98, 76, 112], cream, head, 36, 16)
        for i in range(5):
            t = along(-pi, pi, 45)
            y = 1689 + i * 20 + 12 * sin(t + 0.4 * i) * (-1) ** i
            f = 1 - 0.024 * i * i
            cord(
                vec(91 * f * sin(t), y, -10 + 107 * f * cos(t)),
                18,
                cream if i != 1 else trim,
                head,
                ref_axis=(0, 1, 0),
                n=10,
            )
        oval([0, 1763, -10], [67, 31, 74], cream, head)
    elif name == 'aya':
        braids('locks')
    elif name == 'zuri':
        braids('crown')
        t = along(-1.66, 1.66, 27)
        cord(vec(95 * sin(t), 1700 - 16 * cos(2 * t), -8 + 110 * cos(t)), 4, trim, head)
        oval([0, 1689, 102], [9, 15, 5], web, head)
    elif name == 'kai':
        crop('salt')
        fringe(-1, True)
    elif name == 'ash':
        crop('spike')
        for i in (-1, 1):
            sweep(
                [(42 * i, 1752, 58), (55 * i, 1720, 83), (64 * i, 1679, 77), (70 * i, 1651, 62)],
                [12, 17, 10, 0.5],
                0.6,
                [1, 0, 0],
            )
    # Hairlines meet the tapered scalp. Keep the side locks turned inward.
    if name in ('lux', 'cleo', 'aya'):
        for s in (-1, 1):
            for j in range(6):
                a = 1.48 + j * 0.285
                path = [
                    (s * 36, 1757, -10),
                    (s * 90 * sin(a), 1693, -12 + 100 * cos(a)),
                    (s * 94 * sin(a), 1632, -9 + 105 * cos(a)),
                    (s * 77 * sin(a), 1566 + 24 * cos(j * 2), -8 + 78 * cos(a)),
                ]
                sweep(path, [9, 16, 15, 0.8], 0.14 + 0.08 * (j % 3), [cos(a), 0, -s * sin(a)], 0.7, 8, 12)
    # Follow the rounded crouch envelope, particularly behind the crown.
    for points, *_ in pieces[first:]:
        _x, y, z = points.T
        y -= ease(y, 1730, 1800) * np.maximum(0, y - 1781) * 0.76
        z += ease(y, 1640, 1760) * np.maximum(-z - 105, 0) * 0.58
