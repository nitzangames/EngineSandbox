"""Original screen prints on the front, back and sleeve UV islands."""

from math import cos, pi, sin

from style import kit, name

base, pale, shadow, bright, dark, web = ['#' + c for c in kit[:6]]
ivory = '#fff3db'


def print_fabric(d):
    d.rectangle((0, 0, 2047, 935), base)
    if name in prints:
        return prints[name](d, kit)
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
        elif name in ('kai', 'cole', 'otis', 'cleo', 'pippa', 'hugo'):
            if front:
                poly([(-135, 0), (135, 0), (0, 451)], pale if name not in ('kai', 'pippa') else dark)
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
        elif name in ('rafi', 'zuri', 'inez'):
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


# Vertical pixels per millimetre run ahead of horizontal ones on the torso panel.
tall = 1.34


def star_points(cx, cy, r, inner=0.42, n=4):
    return [
        (cx + sin(i * pi / n) * r * (inner if i % 2 else 1), cy - cos(i * pi / n) * r * tall * (inner if i % 2 else 1))
        for i in range(n * 2)
    ]


def dot(d, cx, cy, r, color):
    d.ellipse((cx - r, cy - r * tall, cx + r, cy + r * tall), color)


def beekeeper(d, c):
    base, amber, comb, honey, brown, strap = ['#' + v for v in c[:6]]

    def cell(cx, cy, r):
        return [(cx + r * cos(pi / 6 + i * pi / 3), cy + r * tall * sin(pi / 6 + i * pi / 3)) for i in range(6)]

    def grid(r, col, row):
        return 336 + r * 1.732 * (col + row / 2), 0 + r * tall * 1.5 * row

    # Quilting in small hexagons over the whole jacket.
    r = 40
    for row in range(-1, 19):
        for col in range(-14, 46):
            cx, cy = grid(r, col, row)
            if -r < cx < 2050 and cy < 935:
                d.line(cell(cx, cy, r) + cell(cx, cy, r)[:1], '#d9c390', 4)

    def cluster(x, y, r, cells):
        for col, row, fill in cells:
            cx, cy = x + r * 1.732 * (col + row / 2), y + r * tall * 1.5 * row
            d.polygon(cell(cx, cy, r * 1.04), brown)
            d.polygon(cell(cx, cy, r * 0.82), {0: base, 1: amber, 2: honey}[fill])
            if fill:
                d.polygon(cell(cx - r * 0.12, cy - r * 0.22, r * 0.3), '#fff0a8' if fill == 1 else '#ffc93a')

    cluster(322, 385, 46, [
        (0, 0, 1), (1, 0, 2), (-1, 0, 2), (0, 1, 1), (-1, 1, 1), (1, -1, 1), (0, -1, 2),
        (-2, 1, 0), (2, -1, 0), (-1, 2, 2), (-2, 2, 1),
    ])
    # A single drip of honey off the lowest cell.
    d.line((214, 560, 214, 690), honey, 15)
    dot(d, 214, 694, 17, honey)
    cluster(976, 390, 55, [
        (col, row, 2 if (col - row) % 3 == 0 else 1)
        for row in range(-2, 3)
        for col in range(-2, 3)
        if abs(col + row) <= 2
    ])
    # A bee seen from above with its wings spread, across the back comb.
    def petal(x, y, angle, length, width):
        pts = []
        for i in range(40):
            a = i * 2 * pi / 40
            u, v = length / 2 * (1 + cos(a)), width / 2 * sin(a)
            pts.append((x + u * cos(angle) - v * sin(angle), y + (u * sin(angle) + v * cos(angle)) * tall))
        return pts

    for side in (-1, 1):
        for angle, length, width in [(-0.5, 150, 78), (0.35, 108, 56)]:
            turn = angle if side > 0 else pi - angle
            pts = petal(976 + side * 14, 372, turn, length, width)
            d.polygon(pts, '#eaf6f4')
            d.line(pts + pts[:1], brown, 8, joint='curve')
            d.line((976 + side * 24, 372, 976 + side * (24 + length * 0.62 * cos(angle)), 372 + length * 0.62 * sin(angle) * tall),
                   '#b9d6d4', 6)
    # Pointed, striped abdomen, fuzzy thorax and a small head.
    body = [(976 + sin(a) * 50 * (1 - 0.35 * max(0, cos(a)) ** 4), 470 + cos(a) * 92) for a in
            [i * 2 * pi / 48 for i in range(48)]]
    d.polygon(body, brown)
    for y, w in [(434, 47), (482, 45), (528, 29)]:
        d.rectangle((976 - w, y, 976 + w, y + 24), '#ffd23f')
    dot(d, 976, 366, 36, '#2e1a12')
    dot(d, 976, 366, 24, '#f2a81e')
    dot(d, 976, 303, 24, brown)
    for s in (-1, 1):
        d.line([(976 + s * 10, 285), (976 + s * 22, 245), (976 + s * 48, 232)], brown, 7, joint='curve')
        dot(d, 976 + s * 50, 232, 8, brown)


def courier(d, c):
    teal, lime, deep, orange, ink_, web_ = ['#' + v for v in c[:6]]
    for x in (336, 976):
        flip = 1 if x == 336 else -1

        def poly(points, color, x=x, flip=flip):
            d.polygon([(x + flip * u, v) for u, v in points], color)

        # A lime block sweeping down from one shoulder to the other side.
        poly([(-330, 0), (330, 0), (330, 240), (-330, 640)], lime)
        poly([(-330, 640), (330, 240), (330, 292), (-330, 692)], '#f3fbff')
        poly([(-330, 692), (330, 292), (330, 340), (-330, 740)], deep)
        for s in (-1, 1):
            poly([(s * 262, 330), (s * 330, 300), (s * 330, 935), (s * 228, 935)], deep)
        for i in range(3):
            v = 748 + i * 34
            poly([(40, v), (190, v - 80), (190, v - 62), (40, v + 18)], lime)


def painter(d, c):
    import numpy as np

    base, pale, shadow, bright = ['#' + v for v in c[:4]]
    turquoise, yellow, white = '#2fc7c0', '#ffd23f', '#fff7e6'
    rng = np.random.default_rng(5)

    def splash(x, y, r, color, drips=2):
        phase = rng.uniform(0, 2 * pi)
        points = []
        for i in range(96):
            a = i * 2 * pi / 96
            reach = r * (0.9 + 0.13 * sin(3 * a + phase) + 0.09 * sin(5 * a - phase) + 0.04 * sin(11 * a))
            points.append((x + sin(a) * reach, y + cos(a) * reach * tall))
        d.polygon(points, color)
        for i in range(7):
            a = phase + i * 0.9 + rng.uniform(-0.2, 0.2)
            far = r * rng.uniform(1.25, 1.6)
            u, v = x + sin(a) * far, y + cos(a) * far * tall
            d.line((x, y, u, v), color, int(r * 0.14))
            dot(d, u, v, r * rng.uniform(0.11, 0.17), color)
        for i in range(11):
            a, far = rng.uniform(0, 2 * pi), r * rng.uniform(1.55, 2.15)
            dot(d, x + sin(a) * far, y + cos(a) * far * tall, r * rng.uniform(0.06, 0.17), color)
        for i in range(drips):
            u = x + (i - (drips - 1) / 2) * r * 0.62 + rng.uniform(-8, 8)
            end = y + r * tall * (1.15 + 0.75 * ((i * 5 + 1) % 3) / 2 * rng.uniform(0.7, 1.1))
            d.line((u, y, u, end), color, int(r * 0.11))
            dot(d, u, end, r * 0.1, color)

    # Front, with a second colour thrown over the first.
    splash(228, 505, 88, turquoise, 2)
    splash(268, 455, 34, white, 1)
    splash(462, 660, 66, yellow)
    splash(472, 618, 24, turquoise, 0)
    # One shoulder, front and back.
    splash(486, 150, 76, white, 3)
    splash(440, 100, 42, yellow, 1)
    splash(862, 335, 64, white, 2)
    # Back.
    splash(1045, 560, 58, yellow)
    splash(905, 690, 40, turquoise, 1)
    for i in range(70):
        dot(d, rng.uniform(0, 1300), rng.uniform(250, 900), rng.uniform(3, 7),
            [turquoise, yellow, white][i % 3])
    # A few flecks on the rolled sleeves.
    for i in range(34):
        dot(d, rng.uniform(1340, 2000), rng.uniform(180, 450), rng.uniform(4, 11), [turquoise, yellow, white][i % 3])
    d.line((336, 0, 336, 900), shadow, 6)


def stargazer(d, c):
    base, pale, shadow, gold_, ink_, rust = ['#' + v for v in c[:6]]
    # Diamond quilting across the coat.
    for x in range(-940, 2990, 108):
        d.line((x, 0, x + 700, 935), shadow, 6)
        d.line((x, 0, x - 700, 935), shadow, 6)
        d.line((x + 9, 0, x + 709, 935), pale, 3)

    def constellation(x, stars, links):
        for a, b in links:
            d.line((x + stars[a][0], stars[a][1], x + stars[b][0], stars[b][1]), '#e8a52c', 11)
        for u, v, r in stars:
            dot(d, x + u, v, r * 0.95, '#072a31')
            if r > 26:
                d.polygon(star_points(x + u, v, r * 1.55, 0.36), gold_)
            dot(d, x + u, v, r * 0.68, gold_)
            dot(d, x + u, v, r * 0.3, '#fff4c4')

    constellation(
        336,
        [(-150, 215, 24), (-62, 340, 34), (50, 300, 22), (150, 190, 36), (30, 500, 25), (-96, 610, 30), (118, 640, 23)],
        [(0, 1), (1, 2), (2, 3), (2, 4), (4, 5), (4, 6), (1, 5)],
    )
    constellation(
        976,
        [(-190, 190, 30), (-78, 300, 26), (20, 240, 40), (160, 330, 28), (88, 480, 34), (-60, 520, 26),
         (-150, 690, 34), (150, 700, 26)],
        [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 1), (5, 6), (4, 7)],
    )
    for i in range(90):
        x = (i * 167 + 41) % 1290
        y = 90 + (i * 263) % 800
        if i % 4:
            dot(d, x, y, 3 + i % 3, '#ffe9a8')
        else:
            d.polygon(star_points(x, y, 13), gold_)
    for i in range(26):
        d.polygon(star_points(1350 + (i * 131) % 640, 100 + (i * 89) % 800, 8 + i % 4 * 3), gold_)


prints = {'odell': beekeeper, 'tomas': courier, 'arlo': painter, 'sami': stargazer}
