"""Sculpted hair, headgear and facial hair, in the shared head frame."""

import numpy as np
from hair import cap, light, sweep
from mesh import along, cord, ease, mix, oval, patch, pieces, rgb, rings, vec, ray_caster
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
        rings(
            [
                (1694, 90, 107, -11),
                (1733, 93, 105, -8),
                (1762, 88, 98, -8),
                (1785, 75, 83, -9),
                (1794, 22, 26, -8),
                (1794, 0, 0, -8),
            ],
            head,
            cloth,
            48,
        )
    rings(
        [(1697, 92, 110, -10), (1701, 97, 113, -10), (1723, 99, 115, -10), (1727, 94, 109, -10)],
        head,
        web if name == 'pippa' else ink,
        48,
    )
    rings([(1702, 98, 114, -10), (1707, 99, 115, -10)], head, trim, 48)
    if name == 'cole':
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
    if name in hats:
        hats[name]()
    elif name in ('cleo', 'cole', 'pippa'):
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


def straw_hat():
    # A wide woven brim with the net veil rolled up on top of it.
    straw, dark = rgb('e3b860'), rgb('b98a3a')
    net, mesh_line = rgb('59655f'), rgb('b9c6bd')
    t = along(-pi, pi, 73)
    r = np.array([0.5, 0.7, 0.86, 0.985, 1.0, 0.985, 0.85, 0.5])[:, None]
    lift = np.array([-3, -3, -3, -2, 2, 6, 7, 6])[:, None]

    def height(radius, a):
        return 1693 + 14 * cos(a) * radius**3 - 5 * sin(a) ** 2 * radius**3

    w, d = 178, 188
    brim = vec(w * r * sin(t), height(r, t) + lift, -9 + d * r * cos(t))
    patch(brim, straw, head)
    for f in (0.6, 0.68, 0.96):
        cord(vec(w * f * sin(t), height(f, t) + 8, -9 + d * f * cos(t)), 2.2, dark, head, n=5, ref_axis=(0, 1, 0))
    cord(brim[4], 4.5, dark, head, n=6, ref_axis=(0, 1, 0))
    rings(
        [(1690, 93, 110, -10), (1722, 97, 111, -9), (1760, 92, 104, -9), (1786, 80, 89, -9), (1799, 54, 60, -9),
         (1803, 0, 0, -9)],
        head, straw, 56,
    )
    for y, cw, cd in [(1746, 96, 109), (1764, 92, 104), (1781, 85, 95), (1798, 58, 64)]:
        cord(vec(cw * sin(t), y + 0 * t, -9 + cd * cos(t)), 2.1, dark, head, n=5, ref_axis=(0, 1, 0))
    rings([(1716, 97, 113, -10), (1720, 102, 117, -10), (1740, 100, 114, -10), (1744, 94, 108, -10)], head, ink, 56)
    rings([(1727, 102, 117, -10), (1734, 101, 116, -10)], head, rgb('ffc93a'), 56)

    a = along(-pi, pi, 121)
    s = along(-pi, pi, 13)[:, None]

    at = 0.84

    def roll(a):
        # Bunched gauze: uneven folds all the way round.
        thick = 12.5 * (1 + 0.14 * sin(13 * a) + 0.09 * sin(29 * a + 1))
        centre = vec(w * at * sin(a), height(at, a) + 16, -9 + d * at * cos(a))
        return centre, vec(sin(a), 0 * a, cos(a)), thick

    centre, out, thick = roll(a)
    patch(centre + out * (thick * 1.2 * cos(s))[..., None] + vec(0, 1, 0) * (thick * 0.85 * sin(s))[..., None], net, head)
    turn = along(-pi, pi, 481)
    centre, out, thick = roll(turn)
    for hand in (-1, 1):
        angle = hand * 46 * turn
        path = centre + out * (thick * 1.23 * cos(angle))[:, None] + np.outer(thick * 0.88 * sin(angle), [0, 1, 0])
        cord(path, 0.75, mesh_line, head, n=3, m=481, ref_axis=(0, 1, 0))
    for angle in (-1.9, -0.75, 0.75, 1.9, pi):
        centre, out, thick = roll(np.array(angle))
        u = along(-pi, pi, 17)
        cord(centre + out * (17 * np.cos(u))[:, None] + np.outer(13 * np.sin(u), [0, 1, 0]), 3.4, rgb('ffc93a'), head,
             n=6, ref_axis=(np.cos(angle), 0, -np.sin(angle)))


def creases():
    # A few soft lines at the eyes and mouth, for a man of sixty.
    line = mix(rgb('552e28'), rgb('371521'), 0.35)
    for s in (-1, 1):
        for dy, lift in [(5, 8), (-2, -1), (-9, -9)]:
            x = np.array([57, 63, 69])
            y = np.array([1647 + dy * 0.5, 1647 + dy, 1647 + lift + dy])
            cord(vec(s * x, y, face(x, y) - 0.3), [0.6, 0.5, 0.1], line, head, n=5)
        x = np.array([20, 28, 34, 37])
        y = np.array([1613, 1605, 1597, 1590])
        cord(vec(s * x, y, face(x, y) - 0.5), [0.2, 0.9, 0.7, 0.1], line, head, n=5, m=12)
    for h in (1680, 1690):
        x = along(-34, 34, 15)
        y = h + 2 * cos(x * 0.09)
        cord(vec(x, y, face(x, y) - 0.3), np.interp(abs(x), [0, 26, 34], [0.6, 0.5, 0.05]), line, head, n=5)


def beekeeper():
    straw_hat()
    creases()


def helmet():
    # A vented cycle shell: pale, with dark slots running front to back.
    pale, slot, lime = rgb('eef6f4'), rgb('16262d'), rgb('bdf033')
    t = along(-pi, pi, 65)

    def rim(t):
        return np.interp(abs(t), [0, 0.7, 1.35, 1.9, 2.5, pi], [1699, 1693, 1678, 1668, 1656, 1662])

    h = along(0, 1, 21)[:, None]
    a = h * pi / 2
    radius = cos(a) ** 0.98

    def dome(out=0):
        x = (104 + out) * radius * sin(t)
        z = -12 + (122 + out + 12 * (cos(t) < 0) * cos(t) ** 2) * radius * cos(t)
        y = rim(t) + (1803 + out - rim(t)) * sin(a) ** 0.96
        return vec(x, y, z)

    def surface(x, z, lift):
        # Height of the same dome above a point of the plan view.
        long = 122 + 12 * (z < -12) * np.clip(-(z + 12) / 122, 0, 1) ** 2
        u, v = x / 104, (z + 12) / long
        r = np.minimum(1, np.hypot(u, v))
        up = sin(np.arccos(r ** (1 / 0.98))) ** 0.96
        edge = rim(np.arctan2(u, v))
        return vec(x * 1.012, edge + (1803 - edge) * up + lift, z + 1.5 * np.sign(v) * r)

    shell_points = dome()
    patch(shell_points, pale, head)
    patch(dome(-9), slot, head, flip=True)
    cord(shell_points[0], 4.2, slot, head, n=8, ref_axis=(0, 1, 0))
    cord(dome(1.5)[3], 4.5, rgb('0c6670'), head, n=6, ref_axis=(0, 1, 0))

    def strip(centre, width, lo, hi, color, lift, side):
        z = along(lo, hi, 25)
        k = along(-1, 1, 5)[:, None]
        taper = np.maximum(0.05, 1 - abs(along(-1, 1, 25)) ** 3) ** 0.5
        curve = np.sqrt(np.maximum(0.05, 1 - ((z + 12) / 132) ** 2))
        x = side * centre * curve + k * width * taper
        patch(surface(x, z + 0 * k, lift), color, head)

    for side in (-1, 1):
        strip(32, 9, -108, -36, slot, 2.4, side)
        strip(32, 9, -14, 103, slot, 2.4, side)
        strip(68, 9, -84, 70, slot, 2.6, side)
        strip(50, 4, -100, 100, lime, 2.8, side)
    strip(0, 9, -106, -30, slot, 2.4, 1)
    strip(0, 9, -6, 104, slot, 2.4, 1)
    # Short visor and the chin straps with their buckle.
    u = along(-0.78, 0.78, 33)
    k = along(0, 1, 7)[:, None]
    reach = 122 + 20 * k * cos(u * 1.9).clip(0)
    visor = vec((104 + 6 * k) * 0.99 * sin(u), 1703 - 6 * k + 0 * u, -12 + reach * cos(u))
    patch(visor, slot, head)
    patch(visor - [0, 4, 0], slot, head, flip=True)
    cord(visor[-1], 2.6, lime, head, n=6, ref_axis=(0, 1, 0))
    on = ray_caster(1500, 1710)

    def around(ys, azimuths, m=24):
        # Points resting on the skin, looked up from outside towards the axis.
        u, v = along(0, 1, len(ys)), along(0, 1, m)
        out = []
        for y, az in zip(np.interp(v, u, ys), np.interp(v, u, azimuths)):
            aim = np.array([sin(az), 0, cos(az)])
            out.append(on(np.array([0, y, -12]) + aim * 220, -aim, 2.6))
        return np.array(out)

    def under(x, y):
        # Round the front of the chin's lower edge, seen from a little below.
        origin, aim = np.array([x, y - 60, 220.0]), np.array([0, 60, -138.0])
        return on(origin, aim / np.linalg.norm(aim), 3.2)

    meet = 1.30
    for s in (-1, 1):
        front = around([1612, 1645, 1684], [s * meet, s * 1.18, s * 1.1], 16)
        front = np.vstack([front, [s * 93, float(rim(1.1)) + 6, 45]])
        rear = around([1612, 1612, 1628, 1650], [s * meet, s * 1.66, s * 1.94, s * 2.08], 16)
        rear = np.vstack([rear, [s * 93, float(rim(2.1)) + 6, -70]])
        jaw = around([1612, 1590, 1570, 1556], [s * meet, s * 1.08, s * 0.82, s * 0.52], 18)
        chin = np.array([under(s * x, y) for x, y in [(26, 1549), (13, 1543), (0, 1542)]])
        for path in (front, rear, np.vstack([jaw, chin])):
            cord(path, 2.9, slot, head, n=6, flat=0.6)
        oval(around([1612], [s * meet], 1)[0], [4.5, 5.5, 4.5], slot, head, 10, 6)
    oval(under(0, 1542), [10, 4.5, 6], rgb('ff7a2b'), head, 12, 7)


def curls():
    cap(1634, 1584, 22)
    rng = np.random.default_rng(12)

    def ringlet(at, out, down, radius, turns, thick, tint):
        # A tapered corkscrew hanging from the scalp.
        at, out, down = np.array(at, float), np.array(out, float), np.array(down, float)
        out /= np.linalg.norm(out)
        down = down - out * (down @ out)
        down /= np.linalg.norm(down)
        side = np.cross(out, down)
        v = along(0, 1, 15)
        a = v * turns * 2 * pi + rng.uniform(0, 2 * pi)
        path = (
            at
            + np.outer(v * radius * 2.3, down)
            + np.outer(radius * sin(a) * (0.55 + 0.45 * sin(pi * v)), side)
            + np.outer(radius * 0.85 * (cos(a) * 0.5 + 0.5) + 5 * sin(pi * v), out)
        )
        cord(path, thick * np.interp(v, [0, 0.15, 0.75, 1], [0.65, 1, 0.9, 0.3]), mix(hair, light, tint), head, n=5,
             ref_axis=out)

    count = 132
    for i in range(count):
        up = 1 - 1.62 * (i + 0.5) / count
        a = i * 2.39996
        flat = np.sqrt(max(0, 1 - up * up))
        x, y, z = 91 * sin(a) * flat, 1668 + 112 * up, -11 + 107 * cos(a) * flat
        front = cos(a)
        if front > 0.45 and y < 1716:
            continue
        if front > -0.1 and y < 1650:
            continue
        if y < 1612:
            continue
        out = [x / 91**2, (y - 1668) / 112**2, (z + 11) / 107**2]
        down = [0.35 * x / 91, -1, 0.2 * z / 107]
        if up > 0.55:
            down = [x / 91 + 0.5, -0.45, z / 107 + 0.45]
        radius = rng.uniform(7.2, 10)
        if up > 0.8:
            radius *= 0.8
        ringlet(
            [x, min(y, 1772), z], out, down, radius, rng.uniform(1.05, 1.45), rng.uniform(6.4, 8.4),
            rng.uniform(0.08, 0.55),
        )
    # A loose fall across the forehead and in front of the ears.
    for x, y, z, r in [(-52, 1728, 66, 12), (-30, 1736, 80, 13), (-6, 1739, 85, 12), (20, 1737, 82, 13),
                       (44, 1731, 71, 11), (-70, 1712, 42, 11), (70, 1714, 40, 11)]:
        ringlet([x, y, z], [x * 0.5, 40, z], [0.45, -1, 0.15], r * 0.72, 1.25, 6.8, rng.uniform(0.2, 0.6))


def silver_streak():
    cap(1637, 1587, 26)
    silver = rgb('dfe3ee')
    centre, size = np.array([0, 1668, -11]), np.array([91, 116, 108])

    def lay(dirs, lifts):
        d = np.array(dirs, float)
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        return centre + d * size * np.array(lifts)[:, None]

    def comb(phi, start, lift, radius, tint, color=None, drift=0.2, nape=1612, stop=None):
        # A strand on the meridian `phi` (left to right), from the hairline over
        # the crown to the nape. Forelocks drift to one side, all the same way.
        end = min(2.3, np.arccos(np.clip((nape - centre[1]) / (size[1] * 1.02 * cos(phi)), -1, 1)))
        end = end if stop is None else stop
        u = along(0, 1, 8)
        psi = start + (end - start) * u
        side = phi - drift * np.maximum(0, 1 - u / 0.45) ** 1.5
        dirs = np.c_[sin(side), cos(side) * sin(psi + pi / 2), cos(side) * cos(psi + pi / 2)]
        lifts = 1 + (lift - 1) * np.interp(u, [0, 0.14, 0.3, 0.7, 1], [0.1, 1, 1, 0.55, 0.05])
        points = lay(dirs, lifts)
        points[:, 1] = np.maximum(points[:, 1], nape)
        normal = points[3] - centre
        sweep(points, [1.5, radius * 0.8, radius, radius, radius, radius * 0.9, radius * 0.6, 0.5], tint,
              np.cross(normal, points[-1] - points[0]), 0.4, 8, 26, color)

    # psi is measured from the top of the head: negative towards the face.
    for i, phi in enumerate(along(-1.25, 1.25, 23)):
        top = max(0, 1 - abs(phi) / 1.25)
        hairline = -0.92 + 0.14 * sin(2.7 * i) + 0.2 * (abs(phi) > 0.8)
        comb(phi, hairline, 1.05 + 0.08 * top + 0.02 * sin(4.1 * i), 11.5, 0.24 + 0.16 * sin(2.3 * i))
    # Fine loose strands soften the forehead.
    for i, phi in enumerate(along(-0.75, 0.85, 9)):
        comb(phi, -1.04 + 0.1 * sin(3.3 * i), 1.075 + 0.025 * sin(1.9 * i), 4.6, 0.42 + 0.14 * sin(1.7 * i),
             drift=0.3, stop=-0.25)
    # The silver streak follows the same flow.
    comb(0.3, -1.0, 1.22, 10.5, 0.3, silver, drift=0.3)
    comb(0.39, -0.96, 1.19, 6, 0.4, silver, drift=0.3, stop=1.3)


hats = {'odell': beekeeper, 'tomas': helmet, 'arlo': curls, 'sami': silver_streak}
