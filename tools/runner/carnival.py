from itertools import pairwise

import numpy as np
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
    scarf,
    sides,
    star,
    trunk,
    white,
)
from mesh import along, mix, patch, vec
from numpy import cos, pi, sin


def radar():
    berry = 'cb2055'
    violet = '553378'
    coat = trunk(197, 148, '241839', violet, 144, 185)
    coat.band(926, 1004, dark, 8)
    coat.badge(971, 53, gold, berry, d=13)
    for s in sides:
        line(
            [(0, 1110, 127), (s * 52, 1280, 145), (s * 143, 1455, 95)],
            [3, 25, 46],
            berry,
            body,
            n=14,
            m=20,
            flat=0.45,
        )
        # Fan folds between the swept back ribs, with scalloped wingtips.
        root = np.array([s * 29, 1330, -154])
        tips = np.array(
            [(s * 260, 1516, -166), (s * 245, 1249, -202), (s * 191, 1054, -200), (s * 64, 936, -176)]
        )
        u = along(0, 1, 19)
        v = along(0, 1, 17)[:, None]
        for a, b in pairwise(tips):
            far = mix(a, b, u) - sin(pi * u[:, None]) * (0.29 * (a + b) * 0.5 - [0, 326, -54])
            points = mix(root, far, v) + vec(0, 0, -42 * sin(pi * u) * sin(pi * v))
            patch(points, berry, body, flip=s > 0)
            patch(points + vec(0, 0, 6), dark, body, flip=s < 0)
            line(far, 6, dark, body)
        for tip in tips:
            line([root, tip], [16, 5], dark, body)
            puff(tip, [8, 9, 8], gold, body, n=10)
    for y in [1160, 1243, 1326]:
        puff(coat.at(y, 0, 4), [11, 11, 7], gold, body, n=12)
    bow(coat, 1407, berry, gold)
    face = Form(
        [
            (1440, 0, 0, 0),
            (1481, 104, 109, 9),
            (1552, 176, 141, 9),
            (1630, 173, 139, 4),
            (1693, 132, 122, 0),
            (1725, 0, 0, -1),
        ],
        '482557',
        '8952af',
        head,
        features='radar',
    )
    for s in sides:
        for col, d in [(dark, 0), ('ff6b94', 24)]:
            path = np.array([(s * 117, 1601, -13), (s * 169, 1697, 1), (s * 201, 1774, 18)])
            if d:
                path = path * 0.68 + path[1] * 0.32 + [0, 0, d]
            line(path, [50 - d, 59 - d, 2], col, n=18, m=18, flat=0.51)
    puff((0, 1577, 148), [27, 17, 14], 'f24873')
    for side in sides:
        c = face.face(34 * side, 1557 + 2 * side, 0)
        line([c + [0, -33, 7], c + [0, -14, 7], c + [0, -1, 0]], [0.3, 7.5, 8], white, n=14)
    for s in sides:
        puff((s * 11, 1577, 162), [5, 6, 4], dark, n=12)


def splash():
    duck = 'ffdc18'
    red = 'f02133'
    suit = trunk(206, 165, 'ff9a14', duck, 203, 210)
    suit.band(909, 1056, '0d91ba', 10)
    suit.seam(953, 10, white, d=12)
    # A segmented life preserver with alternating white wrap and cord.
    for i in range(12):
        t = along(i * pi / 6, (i + 1) * pi / 6, 13)
        c = vec(215 * sin(t), 1088 + 23 * sin(t), -6 + 184 * cos(t))
        line(c, 56, white if i % 3 == 0 else red, body, axis=(0, 1, 0), n=22)
    for a in along(0, 2 * pi, 13)[:-1]:
        t = along(a, a + pi / 6, 13)
        line(
            vec(268 * sin(t), 1088 + 23 * sin(t) - 16 * sin(6 * (t - a)), -6 + 239 * cos(t)),
            6,
            white,
            body,
            axis=(0, 1, 0),
        )
    for s in sides:
        line(suit.at(along(1235, 1481, 29), s * along(0.04, 0.74, 29), 9), 6, red, body)
        puff(suit.at(1335, pi + s * 0.52, 4), [36, 85, 21], white, body, s * 0.37)
    block((0, 1214, 163), [26, 41, 19], red, body, 0.6)
    block((0, 1219, 182), [13, 9, 4], dark, body, n=12)
    face = Form(
        [
            (1415, 0, 0, 0),
            (1454, 123, 122, 0),
            (1545, 189, 164, 0),
            (1653, 175, 148, 0),
            (1721, 130, 116, 0),
            (1754, 0, 0, 0),
        ],
        'ffaa16',
        'fff032',
        head,
        features='splash',
    )
    face.band(1670, 1718, red, 9)
    face.seam(1697, 6, white, d=10)
    for s in sides:
        puff((s * 32, 1748, 0), [26, 48, 35], duck, angle=-s * 0.46)
    # Fit the mouth to the bill, rolling the upper and lower edges inward.
    bill = Form(
        [
            (1487, 0, 0, 133),
            (1500, 83, 65, 143),
            (1524, 112, 91, 151),
            (1547, 125, 97, 149),
            (1565, 118, 92, 144),
            (1586, 76, 66, 127),
            (1595, 0, 0, 106),
        ],
        'df6123',
        'ffa51c',
        head,
        e=0.86,
        features='bill',
    )
    for s in sides:
        puff(bill.face(32 * s, 1575, 1), [8, 6, 10], 'a44626', angle=s * 0.24, n=14)


def shiitake():
    green = '387755'
    leather = '853222'
    robe = trunk(178, 131, '224c44', green, 150, 190)
    robe.band(930, 1042, green, 10, waves=21)
    robe.seam(956, 8, '93c443', waves=21, d=13)
    robe.band(1042, 1113, leather, 8, tilt=-21)
    robe.badge(1081, 43, gold, green, d=12)
    y = along(1070, 1471, 38)
    for i in [0, pi]:
        line(robe.at(y, i + along(-0.98, 0.84, 38), 8), 27, leather, body, m=48, flat=0.44)
    block((0, 1231, -158), [130, 132, 54], leather, body, 0.57)
    block((0, 1299, -194), [142, 61, 36], 'ba5c27', body, 0.6)
    block((0, 1249, -229), [29, 33, 10], gold, body, 0.56, n=16)
    for s in sides:
        c = robe.at(1088, s * 0.95, 28)
        puff(c, [42, 51, 46], 'ffb223', body)
        puff(c + [0, 34, 0], [49, 26, 48], leather, body)
        puff(c + [8, 57, 1], [9, 20, 8], green, body, angle=-0.43, n=12)
    scarf(robe, 'f78820', 'ffdb60', 1471)
    Form(
        [
            (1387, 0, 0, 0),
            (1441, 96, 90, -4),
            (1518, 152, 139, 0),
            (1590, 151, 140, 0),
            (1659, 128, 114, -6),
            (1671, 0, 0, -7),
        ],
        'ffbc67',
        'fff5c1',
        head,
        features='shiitake',
    )
    cap = Form(
        [
            (1600, 0, 0, 0),
            (1613, 199, 164, 0),
            (1631, 246, 197, 0),
            (1652, 247, 197, 0),
            (1710, 191, 161, 0),
            (1753, 116, 111, 0),
            (1778, 62, 66, 0),
            (1785, 0, 0, 0),
        ],
        '8f1c2e',
        'ff3d25',
        head,
        n=64,
    )
    cap.band(1603, 1639, 'ffca89', 5)
    cap.seam(1640, 6, 'ff9734')
    for j in range(15):
        a = 2 * pi * j / 15
        y = 1682 + 23 * sin(j * 13)
        r = 16 + 13 * (0.5 + 0.5 * cos(j * 5))
        puff(cap.at(y, a, -6), [r * 1.35, r, r * 1.35], white, n=16)
    for j in range(6):
        puff(cap.at(1743, j * pi / 3 + 0.23, -9), [23, 22, 22], 'ffe7b2', n=14)


def bolt():
    navy = '222651'
    lightning = 'ffe528'
    bodywork = trunk(225, 162, '44257e', '6d6fea', 161, 176)
    for y in [932, 1004, 1432]:
        bodywork.band(y, y + 48, navy, 9)
        bodywork.seam(y + 34, 6, lightning, d=10)
    for s in sides:
        puff((0, 1234, s * 151 - 5), [132, 142, 31], navy, body, n=30)
        ellipse((0, 1234, s * 170 - 5), 106, 111, 7, '82eaff', body)
        # The lightning runs down either side of the suit.
        z = s * 187 - 5
        corners = np.array([[57, 131], [-74, -17], [-7, -17], [-58, -131], [74, 17], [7, 17], [57, 131]])
        u = along(0, 1, 10)[:, None]
        for rim in [s, -s]:
            points = vec(u * corners[:, 0], 1234 + u * corners[:, 1], z + rim * 7 * (1 - u))
            patch(points, lightning, body, flip=rim > 0)
    face = Form(
        [
            (1422, 0, 0, 0),
            (1458, 157, 141, 0),
            (1517, 204, 166, 0),
            (1615, 191, 153, 0),
            (1685, 135, 137, 0),
            (1717, 0, 0, 0),
        ],
        '524999',
        'a2daff',
        head,
        features='bolt',
    )
    for j in range(13):
        a = 2 * pi * j / 13
        if cos(a) > 0.49:
            continue
        puff(face.at(1579 + 43 * cos(j * 7), a, -16), [84, 95, 84], '7fa6ee' if j % 2 else '949fe6', n=22)
    for j in range(5):
        x = (j - 2) * 74
        puff((x, 1694 - abs(x) * 0.41, 2), [84, 85, 106], 'bbe7ff' if j % 2 else 'cfefff', n=24)
    for s in sides:
        star(face.face(s * 125, 1531, 5), 24, lightning, head, 4)


def bonbon():
    pink = 'ed2b80'
    turquoise = '22decc'
    colors = [pink, '902bb9', turquoise, 'fcbe23', 'ff552d']
    paper = trunk(190, 153, '6722a7', pink, 181, 188)
    # Cut paper shingles. The free ends kick away from the torso.
    for j in range(8):
        for i in range(22):
            a = 2 * pi * (i + 0.5 * (j % 2)) / 22
            u = along(-1, 1, 6)
            v = along(0, 1, 6)[:, None]
            h = 890 + 73 * j + v * 99 + 11 * abs(u) * (1 - v) + 9 * sin(a * 5)
            points = paper.at(h, a + u * 0.147, 5 + 26 * (1 - v))
            patch(points, colors[j % 5], body, ao=0.47)
            patch(points - [sin(a) * 2, 0, cos(a) * 2], colors[j % 5], body, flip=True)
    paper.band(1449, 1500, '8424b3', 30)
    paper.seam(1466, 7, gold, d=35)
    donkey = Form(
        [
            (1436, 0, 0, 0),
            (1465, 123, 109, 3),
            (1534, 151, 132, 4),
            (1618, 143, 130, 0),
            (1683, 117, 107, 0),
            (1706, 0, 0, 0),
        ],
        'b7218e',
        pink,
        head,
        e=0.78,
        n=36,
        features='bonbon',
    )
    for s in sides:
        puff((s * 124, 1705, -6), [44, 96, 40], turquoise, angle=-s * 0.51, n=20)
        puff((s * 132, 1720, 22), [25, 63, 18], 'ffc82c', angle=-s * 0.51, n=16)
        for j in range(3):
            a = s * (1.32 + j * 0.1)
            puff(donkey.at(1524 + 46 * j, a, 0), [18, 17, 28], colors[j + 1], n=10)
    for j in range(8):
        a = j * pi / 7
        block((0, 1604 + 102 * cos(a), -115 * sin(a)), [46, 55, 38], colors[(j + 1) % 5], e=0.6, n=18)
    muzzle = Form(
        [
            (1440, 0, 0, 93),
            (1456, 89, 68, 104),
            (1497, 133, 103, 112),
            (1542, 122, 84, 112),
            (1574, 77, 59, 104),
            (1586, 0, 0, 90),
        ],
        'ff9313',
        'ffcd42',
        head,
        e=0.76,
        features='muzzle',
    )
    for s in sides:
        puff(muzzle.face(s * 51, 1537, 0), [9, 14, 7], '803948', angle=s * 0.44, n=16)
