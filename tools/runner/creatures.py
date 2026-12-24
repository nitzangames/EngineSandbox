import numpy as np
from mascot_shapes import (
    Form,
    block,
    body,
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


def snaps():
    ink = '27243b'
    pink = 'f74a83'
    vest = trunk(220, 161, ink, '474363', 165, 186)
    vest.band(921, 998, '151731', 10)
    vest.badge(962, 47, pink, white, d=10)
    # Open vest with two studded lapels, textured belly and a spiky ridge.
    vest.band(1000, 1517, 'c8e663', 6, a=-0.40, b=0.40)
    for h in range(1047, 1477, 61):
        line(vest.at(h, along(-0.4, 0.4, 19), 6), 4, '95b748', body)
    for s in sides:
        y = along(1002, 1479, 33)
        line(vest.at(y, 0.4 * s, 10), 9, pink, body)
        lapel = vest.at(along(1220, 1482, 19), s * along(0.42, 0.78, 19), 11)
        line(lapel, np.interp(y[:19], [1002, 1140, 1260], [5, 39, 28]), ink, body, flat=0.51)
        for c in lapel[6::4]:
            puff(c + [0, 0, 20], [8, 8, 6], gold, body, n=10)
    for y in range(1010, 1501, 84):
        c = vest.at(y, pi)
        line([c, c + [0, 45, -85]], [35, 1], pink, body, n=10, m=3, axis=(1, 0, 0))
    skull = Form(
        [
            (1442, 0, 0, 0),
            (1485, 151, 124, 0),
            (1545, 179, 149, 0),
            (1640, 163, 139, -5),
            (1701, 131, 119, -10),
            (1722, 0, 0, -13),
        ],
        '277e3f',
        '9ad639',
        head,
        e=0.77,
        features='snaps',
    )
    for j in range(5):
        z = -120 + j * 53
        h = 1670 + 32 * sin(j * 0.75)
        line([(0, h, z), (0, h + 86, z - 24)], [32, 1], pink, n=16, m=3)
    jaw = Form(
        [
            (1461, 0, 0, 104),
            (1477, 123, 82, 112),
            (1512, 162, 112, 125),
            (1550, 174, 118, 130),
            (1588, 169, 104, 133),
            (1612, 131, 77, 120),
            (1623, 0, 0, 112),
        ],
        'e2ef83',
        '76be39',
        head,
        e=0.65,
        features='jaw',
    )
    for s in sides:
        nose = jaw.face(s * 84, 1605)
        puff(nose, [23, 15, 19], '5ca533')
        puff(nose + [0, 9, 10], [12, 8, 10], ink)
        for j in range(4):
            puff(skull.at(1574 + 24 * (j % 2), s * (1.5 + 0.37 * j), -1), [12, 16, 16], '397e32', n=12)


def fizz():
    berry = 'e82a51'
    blue = '12cee0'
    steel = 'b5d8ed'
    can = Form(
        [
            (890, 0, 0, -8),
            (912, 151, 134, -8),
            (944, 162, 142, -8),
            (997, 186, 165, -6),
            (1533, 181, 161, 0),
            (1674, 172, 158, 0),
            (1722, 149, 136, 0),
            (1739, 149, 136, 0),
            (1740, 0, 0, 0),
        ],
        'aa1553',
        berry,
        m=52,
        n=64,
        features='fizz',
    )
    for h in (928, 1726):
        can.band(h - 13, h + 14, steel, 7)
        can.seam(h + 12, 6, white, d=7)
    puff((0, 1740, 0), [151, 7, 135], steel, n=40, shiny=True)
    ellipse((0, 1740, 100), 27, 7, 5, dark)
    path = [(-52, 1734, 53), (-64, 1780, 53), (-114, 1790, 53), (-157, 1795, 53)]
    line(path, 15, white, n=16)
    for i in range(3):
        x = -157 + i * 24
        line([(x, 1794 - i * 4, 53), (x + 11, 1793 - i * 4, 53)], 16, blue, n=12, m=2)
    for y, w, c in [(1072, 71, blue), (1157, 16, white), (1360, 102, white), (1469, 17, blue)]:
        can.band(y, y + w, c, 2, tilt=103)
    for s in sides:
        for j in range(14):
            a = j * 2.4 + s * 0.72
            y = 1010 + (j * 37 + s * 146) % 456
            r = 7 + j * 5 % 11
            puff(can.at(y, a, 0), [r, r, r], white if j % 2 else blue, body, n=10, shiny=True)
        c = can.at(1259, 0 if s > 0 else pi, 11)
        puff(c, [121, 120, 20], '9b1c51', body, n=28)
        puff(c + [0, 0, s * 8], [111, 111, 18], blue, body, n=28)
        star(c + [0, 0, s * 26], 102, white, body, 8, rotate=0.2)
        star(c + [0, 0, s * 34], 61, 'ffcf2b', body, 5, rotate=-0.35)
    line([can.face(25, 1545, -8), can.face(28, 1540, 19)], [10, 15], 'f571b8', n=16, axis=(0, 1, 0))
    puff(can.face(29, 1534, 33), [34, 35, 38], 'ff82ce', n=30, shiny=True)
    puff(can.face(17, 1547, 67), [10, 6, 5], white, angle=0.68, n=12)


def duster():
    violet = '602990'
    mint = '43dfc6'
    coat = trunk(184, 135, '2f1952', violet, 129, 196)
    for j in range(4):
        coat.band(959 + j * 93, 1003 + j * 93, [mint, 'a854c1', 'e740a7', gold][j], 7, waves=12)
    # Four velvet wings. Spot layers lie on the outer face toward the chase camera.
    for s in sides:
        for upper in [False, True]:
            c = np.array([133 * s, 1370 if upper else 1155, -172])
            angle = s * (-0.74 if upper else 0.61)
            r = 213 if upper else 157
            for i, col in enumerate([dark, mint, '482067' if upper else '8530a3']):
                puff(c + [0, 0, -14 * i], [101 - i * 13, r - i * 17, 34], col, body, angle=angle, n=26)
            spot = c + [s * 44, 49 if upper else -51, -61]
            for j, col in enumerate(['ed739e', gold, dark, mint]):
                size = [55, 43, 35, 15][j]
                puff(spot + [0, 0, -j * 6], [size * 0.78, size, 11], col, body, angle=angle, n=16)
    line([(0, 1100, -162), (0, 1284, -189), (0, 1451, -179)], [15, 33, 24], dark, body)
    for j in range(16):
        a = j * pi / 8
        puff(coat.at(1410, a, -6), [54, 62 + 11 * sin(j), 50], 'ffde83' if j % 3 else 'fff3ba', body, n=16)
    face = Form(
        [(1441, 0, 0, 0), (1498, 141, 121, 0), (1592, 174, 154, 0), (1678, 144, 135, 0), (1724, 0, 0, 0)],
        '271847',
        '563983',
        head,
        features='duster',
    )
    for s in sides:
        line(
            [(s * 58, 1685, -8), (s * 82, 1754, 2), (s * 147, 1784, -1), (s * 173, 1766, 0)],
            [10, 8, 7, 4],
            mint,
            m=20,
        )
        puff((s * 161, 1775, 0), [36, 15, 17], gold, angle=-s * 0.33)
    star(face.face(0, 1680, 6), 22, gold, head, 4)
    coat.badge(1277, 61, dark, gold)


def yolk():
    steel = '7899b8'
    navy = '263b63'
    armor = trunk(212, 165, navy, steel, 176, 192, e=0.79)
    for y, c in [(936, navy), (1016, '506b98'), (1102, steel)]:
        armor.band(y, y + 72, c, 11)
        armor.seam(y, 7, gold, d=11)
    for s in sides:
        # Fried egg shield on the breastplate, heraldic sun on the back.
        for t in along(0, 2 * pi, 11)[:-1]:
            puff(
                (91 * sin(t), 1308 + 107 * cos(t), 148 * s - 7),
                [65, 68, 34],
                white if s > 0 else navy,
                body,
                n=14,
            )
        puff((0, 1306, 163 * s - 7), [133, 144, 37], white if s > 0 else navy, body, n=24)
        if s > 0:
            puff((0, 1306, 185), [88, 88, 48], 'ff9910', body, n=28, shiny=True)
        else:
            star((0, 1306, -211), 106, gold, body, 8)
    egg = Form(
        [
            (1432, 0, 0, -7),
            (1476, 135, 132, 0),
            (1570, 162, 155, 0),
            (1691, 136, 137, 0),
            (1750, 90, 98, 0),
            (1777, 42, 60, 0),
            (1783, 0, 0, 0),
        ],
        'ffb833',
        'ffec71',
        head,
        features='yolk',
    )
    egg.band(1445, 1520, white, 8, waves=19)
    egg.band(1702, 1755, white, 8, waves=22)
    puff((0, 1747, -1), [112, 46, 116], white, n=24)
    for s in sides:
        puff((s * 150, 1582, 0), [32, 76, 75], navy)
        puff((s * 172, 1584, 0), [22, 54, 54], steel, shiny=True)
        puff((s * 190, 1584, 0), [14, 21, 21], gold)
    for s in sides:
        for j in range(3):
            puff(egg.face(s * (80 + 14 * j), 1570 + (j % 2) * 12, 2), [5, 5, 6], 'ed6820', n=10)


def bubbles():
    sea = '0a546c'
    mint = '43f7cf'
    orange = 'ff8421'
    tank = trunk(216, 167, '123b57', sea, 181, 203)
    for s in sides:
        block((s * 83, 1217, -193), [64, 221, 54], gold, body, 0.67)
        for y in [1072, 1350]:
            block((s * 83, y, -192), [68, 17, 61], dark, body, n=16)
        block((s * 83, 1449, -190), [25, 23, 26], mint, body, n=16)
        y = along(1005, 1454, 28)
        for r, col in [(26, dark), (9, mint)]:
            line(tank.at(y, s * 0.65, 12 if r == 26 else 25), r, col, body, flat=0.64)
    tank.band(937, 1007, dark, 10)
    tank.badge(1123, 65, mint, orange)
    tank.seam(1437, 25, gold, d=25)
    fish = Form(
        [
            (1433, 0, 0, 0),
            (1488, 158, 129, 12),
            (1587, 194, 174, 10),
            (1687, 158, 147, 0),
            (1743, 101, 97, -6),
            (1761, 0, 0, -6),
        ],
        'ffdf86',
        orange,
        head,
        features='bubbles',
    )
    for s in sides:
        for j in range(3):
            puff(
                (s * (201 + j * 6), 1550 + 32 * j, -5),
                [62, 21, 27],
                'ff8821' if j != 1 else gold,
                angle=s * (j - 1) * 0.41,
                n=16,
            )
    for j in range(19):
        a = j * 2.4
        y = 1494 + (j * 71) % 242
        if cos(a) > 0.56:
            continue
        c = fish.at(y, a, -6)
        line([c, c + vec(42 * sin(a), 0.13 * (y - 1550), 42 * cos(a))], [18, 1], 'ffab20', n=10, m=3)
        puff(c, [20, 20, 17], 'ffb936', n=12)
    for j in range(4):
        puff((0, 1744, -79 + 39 * j), [19, 26 + j * 6, 26], 'ff7430' if j % 2 else gold, n=14)
    # Follow the curve of the cheeks all the way to the strap.
    fish.band(1592, 1641, sea, 5, a=0.713, b=2 * pi - 0.713)
    t = along(0, 2 * pi, 49)
    for s in sides:
        x = s * 72 + 60 * cos(t)
        y = 1629 + 60 * sin(t)
        line(fish.face(x, y, 7), 13, sea, n=12)
        line(fish.face(x, y, 16), 7, mint, n=10)
    block((0, 1630, 197), [14, 10, 6], mint, e=0.65, n=12)
