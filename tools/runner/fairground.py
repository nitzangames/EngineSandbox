import numpy as np
from mascot_shapes import (
    Form,
    block,
    body,
    bow,
    ellipse,
    gold,
    head,
    line,
    puff,
    scarf,
    sides,
    star,
    white,
)
from mesh import along, ease, mix, rgb, vec
from numpy import cos, pi, sin


def banana():
    # The bright yellow skin bends through the spine. Three leaves roll
    # down from the split, framing the boxer's cream face and moustache.
    peel = 'ffcb12'
    green = '008f7e'
    form = Form(
        [
            (886, 0, 0, -12, 0),
            (908, 158, 135, -9, 0),
            (964, 179, 144, -3, 0),
            (1180, 173, 152, 2, 4),
            (1360, 161, 151, 8, 5),
            (1485, 136, 139, 10, 3),
            (1570, 115, 117, 5, 0),
            (1660, 110, 106, 2, 0),
            (1714, 92, 91, -6, -7),
            (1753, 58, 65, -13, -26),
            (1777, 29, 42, -22, -50),
            (1784, 0, 0, -22, -50),
        ],
        'f59b09',
        'fff042',
        e=0.85,
        m=53,
    )
    for a in [-2.4, -1.4, -0.66, 0.66, 1.4, 2.4, pi]:
        y = along(984, 1700, 32)
        line(form.at(y, a), 5, 'ffdf38', body, axis=(1, 0, 0) if abs(a) > 2 else (0, 0, 1))
    stem = [(-39, 1754, -20), (-61, 1769, -15), (-84, 1772, -4), (-110, 1774, 8)]
    line(stem, [34, 27, 23, 20], 'a3bd28', n=16)
    puff(stem[-1], (11, 20, 21), '60362a', angle=-0.17)
    for s in sides:
        path = [
            (s * 78, 1583, 36),
            (s * 136, 1566, 40),
            (s * 170, 1512, 29),
            (s * 191, 1466, 4),
            (s * 207, 1453, -26),
        ]
        line(path, [31, 43, 33, 18, 1], peel, body, n=16, m=23, flat=1.28)
        line(np.array(path) + [0, 0, 17], [24, 32, 23, 12, 1], 'fff2a2', body, n=12, m=23, flat=1.3)
        puff(path[-1], (8, 8, 10), '824231', body)
    line(
        [(0, 1558, -92), (0, 1505, -162), (0, 1413, -194), (0, 1338, -191), (0, 1308, -161)],
        [65, 77, 58, 34, 1],
        'ffd21c',
        body,
        n=24,
        m=26,
        flat=0.32,
    )
    Form(
        [
            (1512, 0, 0, 81),
            (1538, 85, 57, 71),
            (1600, 106, 69, 65),
            (1665, 104, 65, 66),
            (1716, 73, 49, 57),
            (1732, 0, 0, 51),
        ],
        'ffbf58',
        'fff29c',
        head,
        features='banana',
    )
    for s in sides:
        line(
            [
                (s * 2, 1595, 139),
                (s * 23, 1596, 142),
                (s * 51, 1586, 133),
                (s * 74, 1590, 114),
                (s * 83, 1610, 104),
            ],
            [6, 15, 12, 7, 1],
            '592233',
            m=18,
            n=12,
        )
        for x, y in [(71, 1435), (92, 1416), (100, 1437), (55, 1134), (78, 1154)]:
            puff(form.face(x * s, y, 1), [4, 6, 4], 'b86c1c', body, n=10)
    puff((0, 1606, 136), (18, 12, 13), 'fa9c28')
    form.band(898, 1048, '137881', 12)
    form.band(997, 1104, green, 20)
    for y in [1001, 1098]:
        form.seam(y, 6, white, d=22)
    for back in [False, True]:
        form.badge(1054, 68, gold, 'ffcf31', back, 22)
    for s in sides:
        for a in [1.22, 1.57, 1.92]:
            puff(form.at(1051, a * s, 23), [7, 26, 11], gold, body)


def hotdog():
    bun = 'efa045'
    red = 'd83522'
    frank = Form(
        [
            (886, 0, 0, -8),
            (912, 147, 115, -8),
            (958, 167, 142, -8),
            (1054, 135, 146, 12),
            (1240, 113, 127, 42),
            (1434, 116, 119, 38),
            (1534, 114, 110, 26),
            (1669, 112, 106, 14),
            (1721, 94, 83, 8),
            (1738, 72, 61, 5),
            (1743, 0, 0, 3),
        ],
        'aa211e',
        'ef5530',
        m=51,
        features='hotdog',
    )
    for s in sides:

        def bread(h, t, col, s=s):
            inner = ease(s * sin(t), -0.25, -0.65)
            return mix(col, rgb('ffe2a0'), inner * 0.98)

        roll = Form(
            [
                (903, 0, 0, -38, s * 83),
                (924, 80, 105, -25, s * 95),
                (995, 97, 148, -15, s * 108),
                (1260, 97, 161, -12, s * 108),
                (1452, 95, 146, -12, s * 110),
                (1514, 78, 122, -7, s * 109),
                (1555, 55, 84, -4, s * 103),
                (1573, 0, 0, 0, s * 89),
            ],
            'd56e24',
            bun,
            paint=bread,
        )
        for j in range(18):
            y = 984 + ((j * 97 + s * 22) % 499)
            a = s * (0.31 + 2.57 * ((j * 0.382) % 1))
            puff(roll.at(y, a, 1), [4, 10, 4], 'ffe497', body, 0.48 * sin(j * 17), n=10)
    Form(
        [
            (931, 0, 0, -75),
            (957, 136, 67, -84),
            (1157, 170, 93, -90),
            (1441, 159, 88, -84),
            (1532, 80, 69, -69),
            (1547, 0, 0, -57),
        ],
        'd07025',
        'e99c3e',
    )
    for side in [1, -1]:
        y = along(987, 1464, 98)
        x = 58 * sin((y - 990) * 0.046)
        path = frank.face(x, y, 8) if side > 0 else vec(x, y, -179 + 19 * ((y - 1240) / 223) ** 2)
        line(path, 14, 'ffce0e' if side > 0 else 'b7391b', body, m=100, n=12)
        for end in (path[0], path[-1]):
            puff(end, [15, 15, 15], gold if side > 0 else red, body, n=12)
    for s in sides:
        for j in range(9):
            y = 1036 + j * 48
            block(
                frank.face(s * (73 + 6 * sin(j)), y, 8),
                [13, 16, 11],
                '7cad25' if j % 2 else 'b5d52c',
                body,
                0.57,
                s * (0.63 + j * 0.98),
                n=12,
            )
    block(frank.face(14, 1587, -1), [9, 9, 4], white, e=0.4)
    # Folded paper diner cap with a painted check stripe.
    block((0, 1754, 5), [108, 34, 93], white, e=0.39, angle=-0.042)
    block((0, 1743, 6), [110, 8, 95], red, e=0.45, angle=-0.042)
    line([(-86, 1790, 21), (-16, 1788, 32), (86, 1786, 20)], 4, 'efdbaf')
    for i in range(-3, 4):
        block((i * 20, 1760 - i + (i % 2) * 10, 98), [10, 6, 3], red, e=0.3, n=12)
    frank.band(915, 948, red, 7)


def sundae():
    pink = 'ff74a2'
    mint = '6ef5cf'
    cocoa = '632338'
    cone = Form(
        [
            (895, 0, 0, -13),
            (919, 172, 135, -14),
            (978, 183, 143, -12),
            (1080, 148, 126, -8),
            (1350, 198, 160, -11),
            (1400, 181, 150, -12),
            (1425, 0, 0, 0),
        ],
        'cb6224',
        'ffc966',
    )
    for a in along(0, 2 * pi, 13)[:-1]:
        for s in sides:
            h = along(985, 1366, 39)
            line(cone.at(h, a + s * (h - 1000) * 0.0064, 2), 5, 'ffbe60', body, n=6, axis=(0, 1, 0))
    cone.band(908, 996, cocoa, 10)
    cone.seam(988, 9, pink, d=10)
    scoop = Form(
        [
            (1230, 0, 0, 0),
            (1289, 166, 143, 0),
            (1363, 202, 172, 0),
            (1422, 183, 160, -5),
            (1492, 152, 136, -4),
            (1541, 0, 0, 0),
        ],
        'd83375',
        'ffb7c6',
    )
    for j, a in enumerate(along(0, 2 * pi, 14)[:-1]):
        c = scoop.at(1322, a, -4)
        puff(c, [48, 43 + 23 * (j % 3), 44], pink, body, n=20)
    face = Form(
        [
            (1427, 0, 0, 0),
            (1453, 117, 124, 0),
            (1513, 174, 162, 0),
            (1617, 175, 160, 0),
            (1705, 131, 134, -5),
            (1749, 0, 0, -6),
        ],
        '2cafaf',
        mint,
        head,
        features='sundae',
    )
    puff((0, 1701, 0), (147, 55, 144), cocoa, n=40, shiny=True)
    for j, a in enumerate(along(-pi, pi, 15)[:-1]):
        h = 1681 if abs(a) < 0.95 else 1643 + 25 * sin(9 * a)
        c = face.at(h, a, -8)
        line([c, face.at(1692, a, 1), face.at(1722, a, -20)], [17, 23, 29], cocoa, n=10)
        puff(c, [17, 19, 17], cocoa, n=12, shiny=True)
    for j in range(33):
        a = j * 2.4
        y = 1476 + ((j * 57) % 211)
        if abs(a % (2 * pi) - pi) > 2 and y < 1659:
            continue
        puff(face.at(y, a, 3), [6, 14, 6], [white, pink, gold, cocoa][j % 4], angle=j * 0.92, n=10)
    puff((-14, 1756, 22), (46, 40, 45), 'd92040', n=24, shiny=True)
    line([(-14, 1781, 26), (1, 1800, 23), (27, 1810, 19)], [5, 5, 2], '742334')
    puff((18, 1792, 28), (33, 11, 14), '56b948', angle=0.25, n=14)


def prickles():
    clay = 'd46132'
    cactus = '30ae66'
    lime = 'a0d941'
    pot = Form(
        [
            (886, 0, 0, -16),
            (909, 174, 138, -16),
            (936, 185, 146, -16),
            (1150, 211, 170, -9),
            (1181, 198, 154, -8),
            (1188, 0, 0, -8),
        ],
        'a43728',
        'ed8244',
        e=0.91,
    )
    pot.band(922, 947, '773837', 7)
    pot.band(1096, 1175, clay, 13)
    pot.seam(1170, 9, 'ffaf62', d=13)
    for h, col in [(997, 'ffd25a'), (1024, '177d75'), (1051, white)]:
        pot.seam(h, 11, col, waves=22)
    form = Form(
        [
            (1092, 0, 0, -10),
            (1135, 144, 136, -10),
            (1290, 182, 162, -5),
            (1400, 169, 146, 0),
            (1484, 139, 129, 0),
            (1621, 151, 145, 0),
            (1710, 127, 120, 0),
            (1752, 87, 86, 0),
            (1772, 0, 0, 0),
        ],
        '16744c',
        '70d84e',
        m=48,
        features='prickles',
    )
    for j in range(12):
        a = j * pi / 6
        front = min(j, 12 - j) < 3
        h = along(1180, 1488 if front else 1766, 38)
        line(form.at(h, a, -6), 13, cactus, body, axis=(1, 0, 0) if j % 6 == 0 else (0, 0, 1), n=8)
        for y in range(1210 + (j % 2) * 49, 1390 if front else 1726, 112):
            if 1398 < y < 1492:
                continue
            c = form.at(y, a, 5)
            puff(c, [10, 12, 9], lime, body, n=9)
            for s in sides:
                line(
                    [c, c + vec(24 * sin(a) + s * 10 * cos(a), 14 + s * 10, 24 * cos(a) - s * 10 * sin(a))],
                    [5, 0],
                    white,
                    body,
                    n=5,
                    m=2,
                )
    scarf(form, 'ed3747', gold, 1485)
    for i in range(9):
        t = i * pi * 2 / 9
        puff((78 + 45 * cos(t), 1730 + 43 * sin(t), 74 - 12 * sin(t)), [37, 19, 22], 'fc3385', angle=t, n=16)
    puff((80, 1730, 91), [31, 29, 23], gold, n=20)
    for s in sides:
        puff((s * 139, 1664, 0), [46, 67, 42], cactus, angle=-s * 0.34)
        puff((s * 159, 1699, 29), [11, 22, 6], lime, angle=-s * 0.34, n=10)


def kernel():
    red = 'e32d34'

    def stripes(h, t, col):
        return mix(col, rgb(white), ease(cos(14 * t), -0.28, 0.28))

    tub = Form(
        [
            (901, 0, 0, -14),
            (917, 176, 143, -14),
            (990, 180, 151, -11),
            (1320, 207, 169, -7),
            (1487, 214, 165, -5),
            (1494, 205, 152, -5),
            (1495, 0, 0, -5),
        ],
        red,
        red,
        n=112,
        paint=stripes,
    )
    tub.band(914, 997, red, 8)
    tub.band(1433, 1492, red, 10)
    for y in [926, 984, 1446, 1488]:
        tub.seam(y, 6, gold, d=11)
    bow(tub, 1401, '202043', gold)
    for s in sides:
        puff((0, 1209, 168 * s - 6), [127, 124, 23], 'b71b37', body, n=32)
        ellipse((0, 1209, 181 * s - 6), 106, 106, 7, gold, body)
        star((0, 1209, 194 * s - 6), 85, white, body)
        puff((0, 1209, 200 * s - 6), [28, 28, 12], gold, body, n=16)
    corn = Form(
        [
            (1412, 0, 0, 0),
            (1478, 139, 122, 0),
            (1561, 173, 159, 7),
            (1668, 155, 144, 7),
            (1726, 98, 99, 0),
            (1735, 0, 0, 0),
        ],
        'ffb536',
        'fff2ab',
        head,
        features='kernel',
    )
    for j in range(23):
        a = j * 2.39996
        y = 1512 + (j * 87) % 204
        if cos(a) > 0.45:
            continue
        c = corn.at(y, a, -12)
        for k in range(3):
            puff(
                c + [28 * cos(2 * k), 24 * sin(2 * k), -9 * k],
                [48, 47, 41],
                ['ffcf60', 'ffea92', 'fff2b9'][k],
                n=12,
            )
    for i in range(7):
        x = (i - 3) * 40
        puff(
            (x, 1724 - abs(x) * 0.29 + 9 * sin(i * 5), 27),
            [58, 55, 78],
            'fff2ba' if i % 2 else 'ffdf79',
            n=16,
        )
    puff((0, 1576, 165), [23, 19, 17], 'f33725', shiny=True)
