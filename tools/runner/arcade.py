from mascot_shapes import (
    Form,
    block,
    body,
    bow,
    dark,
    ellipse,
    gold,
    head,
    line,
    puff,
    sides,
    star,
    trunk,
    white,
)
from mesh import along, vec
from numpy import cos, pi, sin


def rewind():
    ink = '182039'
    orange = 'ff6431'
    aqua = '20c3bf'
    trunk(197, 142, '115674', '159ba5', 153, 166, e=0.55)
    block((0, 1306, -9), [195, 151, 148], aqua, body, 0.27)
    for s in sides:
        block((0, 1301, 145 * s - 8), [171, 124, 17], ink, body, 0.24)
    block((0, 1316, 158), [127, 65, 12], '51618c', body, 0.24)
    block((0, 1317, 167), [111, 52, 7], 'ffce92', body, 0.24)
    for s in sides:
        puff((s * 57, 1318, 175), [32, 32, 7], ink, body)
        ellipse((s * 57, 1318, 182), 18, 18, 4, white, body)
        puff((s * 57, 1318, 183), [8, 8, 5], aqua, body, n=12)
        puff((s * 80, 1303, -174), [68, 68, 13], '424361', body, n=28)
        for r in [36, 56]:
            ellipse((s * 80, 1303, -184), r, r, 5, ink, body)
        puff((s * 80, 1303, -191), [28, 28, 8], orange, body)
    for j in range(6):
        block((-104 + 42 * j, 1212, 158), [16, 10, 9], orange if j == 1 else aqua, body, n=12)
    for y in [986, 1038, 1090]:
        block((0, y, -9), [177, 20, 142], ink, body, n=24)
    block((0, 1608, -9), [189, 131, 123], ink, e=0.3)
    block((0, 1608, 15), [194, 134, 108], aqua, e=0.3)
    Form(
        [
            (1490, 0, 0, 71),
            (1493, 126, 56, 71),
            (1500, 152, 65, 71),
            (1525, 173, 75, 71),
            (1675, 173, 75, 71),
            (1711, 159, 68, 71),
            (1718, 131, 58, 71),
            (1721, 0, 0, 70),
        ],
        ink,
        '123959',
        head,
        e=0.38,
        m=70,
        features='rewind',
    )
    for s in sides:
        block((s * 193, 1605, 1), [20, 75, 56], ink, e=0.53)
        puff((s * 210, 1605, 1), [15, 43, 43], orange, shiny=True)
        line([(s * 35, 1730, -17), (s * 96, 1780, -12)], 6, ink)
        puff((s * 96, 1780, -12), [17, 17, 17], orange, shiny=True)
        for j in range(3):
            block((s * (88 + j * 18), 1571, 146), [4, 10, 4], 'fe5089', angle=-0.36, n=12)
    for i in range(6):
        block((0, 1542 + i * 23, -133), [113, 5, 5], '49728a', n=16)
    for j in range(4):
        block((-84 + 56 * j, 1504, 140), [18, 7, 7], [orange, gold, aqua, white][j], n=12)


def ribbit():
    lime = '8edf3b'
    teal = '007882'
    jacket = trunk(206, 166, 'f59912', 'ffdd22', 189, 207)
    jacket.band(927, 967, teal, 9)
    y = along(957, 1425, 37)
    line(jacket.at(y, 0, 6), 7, teal, body)
    for h in range(1011, 1411, 86):
        puff(jacket.at(h, 0.105, 6), [10, 10, 6], 'f9ffbd', body, n=12)
    for s in sides:
        y = along(1042, 1144, 16)
        for r, col in [(16, 'e6820e'), (8, teal)]:
            line(jacket.at(y, s * along(0.86, 0.48, 16), 6), r, col, body)
    # Rain hood with a contrasting lining and drawstrings.
    puff((0, 1396, -129), [196, 132, 101], 'eb9b14', body, n=32)
    ellipse((0, 1361, -226), 50, 50, 7, teal, body)
    star((0, 1360, -234), 39, white, body)
    jacket.band(1410, 1497, teal, 17)
    jacket.seam(1468, 12, lime, d=21)
    for s in sides:
        path = jacket.at(along(1316, 1467, 18), s * along(0.51, 0.61, 18), 20)
        line(path, 6, white, body)
        puff(path[0], [10, 16, 10], teal, body)
    face = Form(
        [
            (1437, 0, 0, 0),
            (1468, 137, 123, 8),
            (1525, 199, 161, 8),
            (1580, 197, 157, 6),
            (1635, 160, 137, 0),
            (1668, 77, 91, 0),
            (1678, 0, 0, 0),
        ],
        '3ba346',
        lime,
        head,
        features='ribbit',
    )
    for s in sides:
        # The upper sockets are complete separate lobes of the frog head.
        Form(
            [
                (1681 + 94 * sin(b), 93 * cos(b), 107 * cos(b), 12, 101 * s)
                for b in along(-pi / 2, pi / 2, 23)
            ],
            '70b933',
            lime,
            head,
            n=40,
            m=15,
            features='frog',
        )
        for i in range(3):
            puff((s * (134 + 14 * i), 1667 + i * 14, -83 + 12 * i), [14, 11, 7], '479c36', n=10)
        puff((s * 23, 1602, 152), [7, 8, 5], '326131', n=12)

    for j in range(7):
        a = 2.2 + j * 0.31
        puff(face.at(1554 + 29 * sin(j * 5), a, 3), [16, 19, 7], '319d58', n=14)


def pizza():
    # The whole silhouette is the slice, with a toasted roll at the wide end.
    cheese = Form(
        [
            (885, 0, 0, -18),
            (910, 159, 130, -16),
            (946, 167, 140, -15),
            (1063, 123, 117, -12),
            (1287, 163, 138, -7),
            (1455, 187, 124, -3),
            (1652, 214, 119, 0),
            (1706, 222, 116, 0),
            (1733, 141, 80, 0),
            (1736, 0, 0, 0),
        ],
        'e96718',
        'ffcf3c',
        e=0.56,
        m=46,
        features='pizza',
    )
    cheese.band(914, 991, 'ce2b2a', 9)
    cheese.seam(983, 6, white, d=8)
    for s in sides:
        y = along(1023, 1705, 34)
        line(cheese.at(y, s * 1.78), 18, 'd97c26', body, n=12)
    block((0, 1727, 4), [234, 54, 134], 'd27324', e=0.67, n=40)
    for j in range(14):
        puff(
            (-190 + j * 29, 1740 + 7 * sin(j * 5), 105 - 21 * ((j - 6) / 6) ** 4),
            [23, 18, 18],
            'f99838',
            angle=j * 0.2,
            n=12,
        )
    for i in range(19):
        back = i >= 8
        x, y = (
            [
                (-54, 1091),
                (68, 1192),
                (-69, 1290),
                (41, 1397),
                (-123, 1448),
                (133, 1471),
                (-151, 1632),
                (158, 1663),
            ][i]
            if not back
            else (99 * sin(i * 11), 1004 + 61 * (i - 8))
        )
        d = 1 if not back else -1
        p = cheese.face(x, y, 2)
        if back:
            p[2] = 2 * cheese.section(y)[2] - p[2]
        puff(p, [45, 45, 13], 'b32121', body, n=18)
        puff(p + [0, 0, 6 * d], [40, 40, 10], 'ee4321', body, n=16)
        for a in range(4):
            puff(p + [21 * sin(3.5 * a), 20 * cos(3.5 * a), 14 * d], [5, 6, 3], 'fc8742', body, n=8)
    for x, y in [(65, 1070), (-64, 1174), (94, 1311), (-65, 1390), (131, 1554), (-151, 1555)]:
        c = cheese.face(x, y, 9)
        ellipse(c, 17, 17, 7, dark, body)
        puff(c + [28, 20, 0], [10, 23, 8], '2caa46', body, angle=y * 0.4, n=12)
    for x, h in [(-65, 35), (-7, 70), (70, 22)]:
        y = along(1494, 1494 - h, 16)
        path = cheese.face(x, y, along(-15, 0, 16))
        line(path, along(22, 10, 16), 'ffbf3c', body)
        puff(path[-1], [10, 12, 10], 'ffbf3c', body, n=12)
    cheese.badge(965, 48, white, '25b671', d=10)


def orbit():
    navy = '252253'
    lilac = 'a663ff'
    suit = trunk(199, 158, '6756b6', 'e5edff', 172, 187)
    for y in [946, 1020, 1391, 1434]:
        suit.band(y, y + 31, navy, 12)
        suit.seam(y + 23, 5, '65effc', d=14)
    for s in sides:
        block((s * 96, 1234, -153), [63, 184, 63], navy, body, 0.61)
        block((s * 96, 1234, -175), [55, 145, 56], lilac, body, 0.45)
        for h in [1165, 1206, 1247]:
            block((s * 96, h, -230), [37, 9, 7], '6effff', body, n=12)
    block((0, 1257, 147), [112, 103, 26], navy, body)
    block((0, 1274, 171), [97, 61, 10], '3575a6', body)
    for j in range(4):
        puff((-66 + 44 * j, 1181, 174), [10, 10, 5], [white, gold, lilac, 'fe5968'][j], body, n=12)
    ellipse((0, 1272, 184), 69, 18, 4, '78fdff', body, -0.36)
    puff((0, 1271, 184), [32, 32, 13], 'ff8293', body)
    star((61, 1304, 186), 18, white, body)
    planet = Form(
        [
            (1421, 0, 0, 0),
            (1469, 115, 115, 0),
            (1520, 157, 157, 0),
            (1601, 181, 181, 0),
            (1672, 167, 167, 0),
            (1736, 121, 121, 0),
            (1774, 64, 64, 0),
            (1788, 0, 0, 0),
        ],
        '42269a',
        'ef84fb',
        head,
        n=64,
        features='orbit',
    )
    for h, w, c in [(1485, 25, '8f4ee0'), (1522, 11, 'bf61fc'), (1689, 21, 'ff9fc4'), (1720, 8, white)]:
        planet.band(h, h + w, c, 1.2, tilt=-18)
    a = along(0, 2 * pi, 85)
    for r, d, col in [(210, 6, white), (226, 11, 'ffa83b'), (243, 6, 'fff455'), (257, 3, '4cfdff')]:
        path = vec(r * cos(a), 1569 + 64 * cos(a) - 83 * sin(a), 0.84 * r * sin(a))
        line(path, d, col, n=10, axis=(0, 1, 0))
    puff((231, 1634, -91), [24, 24, 24], '53e8fd', shiny=True)
    for s in sides:
        star(planet.face(s * 106, 1574, 4), 17, white, head, 4)


def mochi():
    rice = trunk(216, 171, 'e3d4bb', 'fff5df', 217, 202, e=0.67)
    rice.band(952, 1350, '14333c', 10)
    for h in [965, 1327]:
        rice.seam(h, 7, '305451', d=11)
    rice.band(1010, 1083, 'e12538', 19, tilt=-28)
    bow(rice, 1052, 'cf1c34', 'ffb12b')
    for j in range(28):
        a = 2 * pi * j / 28
        puff(rice.at(1385 + 27 * sin(j * 5), a, 2), [7, 14, 6], 'f3dbb1', body, j * 0.74, n=10)
    for s in sides:
        puff((s * 133, 1702, -12), [64, 69, 49], dark, n=24)
        puff((s * 144, 1718, 26), [33, 34, 16], '834b5a', n=16)
        # Salmon nigiri pack.
        block((s * 58, 1216, -163), [68, 187, 53], 'fa7041', body, 0.62, s * 0.09)
        for j in range(5):
            block((s * 56, 1098 + j * 61, -217), [59, 8, 5], 'ffca90', body, 0.66, -s * 0.4, 12)
    block((0, 1198, -219), [135, 52, 9], '153138', body, 0.54)
    panda = Form(
        [
            (1425, 0, 0, 0),
            (1457, 146, 121, 0),
            (1535, 203, 165, 0),
            (1612, 189, 162, 0),
            (1691, 151, 138, 0),
            (1730, 87, 94, -7),
            (1742, 0, 0, -9),
        ],
        'ffeac9',
        'fffcef',
        head,
        e=0.9,
        features='mochi',
    )
    puff((0, 1546, 181), [23, 14, 11], '37202a', shiny=True)
    line([(0, 1546, 183), (0, 1536, 187), (0, 1533, 186)], [5, 3, 2], dark)
    panda.band(1652, 1699, 'e83844', 12, tilt=-9)
    puff(panda.face(0, 1675, 12), [35, 35, 15], white)
    puff(panda.face(0, 1676, 27), [19, 19, 7], 'f44642')
    for q in [-1, 1]:
        line(
            [(139, 1663, 50), (194, 1670 + 22 * q, 27), (218, 1676 + 55 * q, -16)],
            [12, 25, 1],
            'e73541',
            flat=0.52,
        )
