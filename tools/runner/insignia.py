"""Original screen prints on the front, back and sleeve UV islands."""

from math import cos, pi, sin

from style import kit, name

base, pale, shadow, bright, dark, web = ['#' + c for c in kit[:6]]
ivory = '#fff3db'


def print_fabric(d):
    d.rectangle((0, 0, 2047, 935), base)
    if name in ('cole', 'cleo', 'otis'):
        d.rectangle((1310, 0, 2047, 935), pale)
    if name in ('mei', 'kai'):
        for i in range(14):
            for j in range(7):
                x = i * 155 + (j % 2) * 75
                y = j * 136 + 26 * sin(i * 4.1)
                if name == 'kai':
                    for k in range(4):
                        a = -0.9 + 0.6 * k
                        d.polygon(
                            [
                                (x, y),
                                (x + 58 * sin(a) - 11, y + 46 * cos(a)),
                                (x + 102 * sin(a), y + 93 * cos(a)),
                                (x + 58 * sin(a) + 11, y + 46 * cos(a)),
                            ],
                            shadow,
                        )
                for k in range(5):
                    a = k * pi * 0.4 + i
                    w = 24 if name == 'kai' else 12
                    cx, cy = x + w * sin(a), y + w * cos(a)
                    d.ellipse((cx - w, cy - w, cx + w, cy + w), pale if (i + j) % 3 else web)
                d.ellipse((x - 9, y - 9, x + 9, y + 9), bright)
    if name == 'vega':
        for x in range(1310, 2048, 32):
            for y in range(330, 458, 32):
                d.rectangle((x, y, x + 31, y + 31), pale if (x // 32 + y // 32) % 2 else dark)
        d.rectangle((1310, 462, 2047, 478), bright)
    for x in (336, 976):
        front = x == 336

        def poly(points, c, x=x):
            d.polygon([(x + u, v) for u, v in points], c)

        def line(points, c, r, x=x):
            d.line([(x + u, v) for u, v in points], c, r, joint='curve')

        def circle(dx, h, r, c, x=x):
            d.ellipse((x + dx - r, h - r, x + dx + r, h + r), c)

        def diamond(dx, h, r, c):
            poly([(dx - r, h), (dx, h - 1.35 * r), (dx + r, h), (dx, h + 1.35 * r)], c)

        def star(dx, h, r, c, n=5):
            poly(
                [
                    (
                        dx + sin(i * pi / n) * r * (0.45 if i % 2 else 1),
                        h - cos(i * pi / n) * r * (0.45 if i % 2 else 1),
                    )
                    for i in range(n * 2)
                ],
                c,
            )

        def wing(y):
            for sign in (-1, 1):
                for j in range(3):
                    h = y + j * 30
                    poly(
                        [
                            (sign * 19, h),
                            (sign * (157 - 22 * j), h - 38),
                            (sign * (132 - 22 * j), h - 7),
                            (sign * 23, h + 23),
                        ],
                        pale,
                    )
            diamond(0, y + 34, 47, bright)
            star(0, y + 34, 25, dark)

        if name in ('vega', 'lux', 'ash'):
            for s in (-1, 1):
                poly(
                    [
                        (321 * s, 0),
                        (128 * s, 0),
                        (117 * s, 243),
                        (219 * s, 390),
                        (156 * s, 764),
                        (321 * s, 930),
                    ],
                    dark,
                )
                line(
                    [(s * 137, 0), (s * 124, 237), (s * 235, 397), (s * 151, 812)],
                    pale if name == 'vega' else web,
                    34,
                )
                line([(s * 118, 0), (s * 107, 244), (s * 213, 403), (s * 139, 811)], bright, 8)
            if name == 'vega':
                for j in range(3):
                    line([(-200, 490 + j * 22), (191, 337 + j * 22)], pale if j != 1 else dark, 22)
                if not front:
                    for a in (0, 68):
                        poly([(-62 + a, 154), (-24 + a, 154), (-52 + a, 307), (-91 + a, 307)], ivory)
            if name == 'lux':
                for j in range(3):
                    for col, r in [(web, 25), (bright, 8)]:
                        line([(-153, 209 + 63 * j), (0, 331 + 63 * j), (153, 209 + 63 * j)], col, r)
                for u in (-97, 97):
                    for y in range(516, 700, 34):
                        diamond(u, y, 10, bright)
            if name == 'ash':
                for i in range(4):
                    poly(
                        [
                            (-320, 52 + i * 89),
                            (69, 319 + i * 42),
                            (315, 31 + i * 41),
                            (309, 77 + i * 48),
                            (77, 383 + i * 37),
                            (-320, 114 + i * 89),
                        ],
                        pale if i == 0 else web,
                    )
        elif name in ('kai', 'cole', 'otis', 'cleo', 'pippa', 'hugo', 'finn'):
            if front:
                poly([(-135, 0), (135, 0), (0, 451)], pale if name not in ('kai', 'pippa') else dark)
                for y in range(68, 396, 38):
                    if name == 'finn':
                        w = (449 - y) * 0.268
                        line([(-w, y), (w, y)], base, 16)
            if name in ('hugo', 'cole', 'otis', 'cleo'):
                for s in (-1, 1):
                    line([(s * 152, 65), (s * 212, 426), (s * 172, 805)], shadow, 17)
                    line([(s * 152, 65), (s * 212, 426), (s * 172, 805)], bright, 3)
                if not front:
                    if name == 'hugo':
                        wing(251)
                    elif name == 'cleo':
                        for h in range(206, 409, 22):
                            line([(-123, h), (123, h)], web, 5)
                        star(0, 318, 120, bright, 8)
                        circle(0, 318, 51, base)
                        diamond(0, 318, 34, pale)
                    elif name == 'cole':
                        poly([(-320, 12), (320, 12), (320, 150), (0, 317), (-320, 150)], web)
                        star(0, 203, 49, pale)
                    else:
                        circle(0, 325, 99, shadow)
                        poly([(-101, 370), (-28, 259), (14, 325), (39, 294), (104, 370)], pale)
                        circle(48, 266, 20, bright)
            if name == 'pippa':
                for y in range(397, 785, 41):
                    line([(-320, y), (320, y)], web, 6)
                line([(-320, 364), (320, 364)], pale, 36)
                circle(102, 268, 37, web)
                star(102, 268, 25, bright)
            if name == 'finn' and not front:
                for y in range(235, 440, 65):
                    line([(-135, y), (0, y + 58), (135, y)], web, 24)
        elif name in ('rafi', 'zuri', 'ren', 'inez'):
            for j in range(4):
                y = 192 + j * 157
                for i in range(-4, 5):
                    if j == 0 or (front and abs(i) < 2):
                        continue
                    diamond(78 * i, y, 37, shadow)
                    diamond(78 * i, y, 24, web)
                    diamond(78 * i, y, 10, bright if j % 2 else pale)
            if not front:
                for r, c in [(156, dark), (138, bright), (121, base)]:
                    circle(0, 356, r, c)
                if name == 'ren':
                    circle(0, 356, 94, pale)
                    circle(27, 337, 85, base)
                else:
                    if name == 'inez':
                        for i in range(7):
                            circle(53 * sin(i * 0.898), 356 + 53 * cos(i * 0.898), 48, shadow)
                            circle(53 * sin(i * 0.898), 356 + 53 * cos(i * 0.898), 39, bright)
                        circle(0, 356, 32, base)
                    elif name == 'rafi':
                        for c, r in [(bright, 97), (web, 78), (shadow, 57), (pale, 27)]:
                            diamond(0, 356, r, c)
                    else:
                        star(0, 356, 119, bright, 13)
                        circle(0, 356, 44, shadow)
                        diamond(0, 356, 28, pale)
            if name == 'inez':
                d.rectangle((x - 320, 564, x + 320, 934), dark)
        elif name == 'nia':
            if front:
                line([(0, 0), (0, 830)], dark, 18)
                star(103, 265, 63, dark)
                star(103, 265, 47, bright)
            else:
                # Roller skate with a flared ankle, a raised sole and two wheels.
                for y in (287, 321, 355):
                    line([(-171, y), (-55, y + 29)], bright, 15)
                poly([(-81, 220), (24, 240), (39, 315), (113, 343), (127, 387), (-91, 387)], dark)
                poly([(-58, 242), (7, 254), (25, 329), (96, 354), (103, 366), (-65, 366)], pale)
                star(-23, 303, 49, bright)
                for u in (-53, 86):
                    circle(u, 423, 32, dark)
                    circle(u, 423, 18, bright)
                    circle(u, 423, 7, pale)
            for y in (558, 600):
                line([(-320, y), (320, y)], bright, 15)
        elif name == 'dax':
            for i in range(8):
                y = 170 + 70 * i
                line([(-319, y - 127), (0, y + 88), (319, y - 127)], web if i % 3 else dark, 26)
            circle(0, 407, 154, dark)
            for r, c in [(138, pale), (126, base), (111, dark)]:
                circle(0, 407, r, c)
            for i in range(-4, 5):
                h = 40 + 51 * cos(2.4 * i) ** 2
                line([(i * 22, 407 - h), (i * 22, 407 + h)], bright if i % 2 else pale, 14)
        elif name == 'bram':
            d.rectangle((x - 320, 0, x + 320, 313), dark)
            for y in (331, 343, 682):
                line([(-320, y), (320, y)], web, 6)
            wing(437)
        elif name == 'aya':
            for i in range(-3, 4):
                line([(i * 130 - 207, 658), (i * 130 + 312, 53)], shadow, 38)
            star(0, 350, 155, dark)
            star(0, 350, 120, bright)
            star(0, 350, 89, pale)
            poly([(-320, 0), (320, 0), (320, 97), (-320, 261)], web)
        elif name == 'tess':
            d.rectangle((x - 320, 0, x + 320, 196), pale)
            d.rectangle((x - 320, 474, x + 320, 934), web)
            for c, y in [(bright, 392), (pale, 433)]:
                line([(-320, y - 83), (0, y + 50), (320, y - 83)], c, 36)
            circle(101 if front else 0, 282, 53, dark)
            star(101 if front else 0, 282, 40, ivory, 6)
