"""Cut lines, high-visibility inlays, abrasion panels and woven team emblems."""

import numpy as np
from mesh import ease, folder, mix, rgb, size, unit, vec
from numpy import sin
from PIL import Image, ImageDraw
from style import face, kit, look, mascot, name, original

shell = '#' + kit.shell
light = '#' + kit.shoulder
seam_color = '#' + kit.seam
steel = '#' + kit.web
ink = '#' + kit.ink
black = '#131826'
oat = '#ffedcc'
sun = '#' + kit.accent


def swift(d, x, y, r):
    # Sun disc with a band of horizon showing through the split tail.
    def poly(pts, col):
        d.polygon([(x + a * r, y + b * r) for a, b in pts], col)

    d.ellipse((x - r * 0.62, y - r * 0.77, x + r * 0.62, y + 0.47 * r), sun)
    for i in range(3):
        t = 0.12 + i * 0.115
        poly([(-0.65, t), (0.65, t), (0.65, t + 0.038), (-0.65, t + 0.038)], shell)
    bird = [
        (-1, -0.56),
        (-0.29, -0.36),
        (-0.04, -0.12),
        (0.18, -0.26),
        (0.27, -0.25),
        (0.43, -0.15),
        (0.25, -0.14),
        (0.08, -0.015),
        (0.47, -0.12),
        (1, -0.68),
        (0.76, -0.13),
        (0.49, 0.1),
        (0.12, 0.19),
        (-0.32, 0.61),
        (-0.24, 0.33),
        (-0.64, 0.48),
        (-0.25, 0.10),
        (-0.38, -0.06),
        (-0.73, -0.17),
        (-0.5, -0.2),
    ]
    poly([(a, b + 0.085) for a, b in bird], ink)
    poly(bird, oat)


def emblem(d, x, y, r):
    if original:
        swift(d, x, y, r)
        return

    def poly(points, color):
        d.polygon([(x + a * r, y + b * r) for a, b in points], color)

    def disc(a, b, radius, color):
        d.ellipse(
            (x + (a - radius) * r, y + (b - radius) * r, x + (a + radius) * r, y + (b + radius) * r), color
        )

    if name == 'mira':
        disc(0.12, -0.19, 0.63, sun)
        # Three waves breaking across a golden sun.
        for i, color in enumerate((ink, oat, ink)):
            h = -0.12 + 0.24 * i
            points = [(u, h + 0.115 * sin(4 * u)) for u in np.linspace(-0.94, 0.94, 55)]
            poly(points + [(u, v + 0.23) for u, v in reversed(points)], color)
    elif name == 'soren':
        disc(0.41, -0.44, 0.33, sun)
        poly([(-1, 0.5), (-0.13, -0.84), (0.26, -0.2), (0.46, -0.44), (0.98, 0.5)], oat)
        poly([(-0.8, 0.5), (-0.13, -0.56), (-0.28, -0.08), (-0.09, -0.18), (0.12, 0.5)], ink)
        poly([(-0.78, 0.62), (0.77, 0.62), (0.63, 0.74), (-0.86, 0.74)], sun)
    elif name == 'hana':
        for a, b, radius, color in [
            (0, 0, 0.92, oat),
            (0, 0, 0.53, sun),
            (0.68, -0.52, 0.24, oat),
            (-0.72, 0.52, 0.18, sun),
        ]:
            poly(
                [
                    (a + radius * u, b + radius * v)
                    for u, v in [
                        (0, -1),
                        (0.24, -0.25),
                        (0.82, 0),
                        (0.24, 0.25),
                        (0, 1),
                        (-0.24, 0.25),
                        (-0.82, 0),
                        (-0.24, -0.25),
                    ]
                ],
                color,
            )
        disc(0, 0, 0.155, ink)
    else:
        for i in range(-4, 4):
            for j in range(-1, 2):
                if (i + j) % 2:
                    poly(
                        [
                            (0.25 * i, 0.2 * j - 0.1),
                            (0.25 * i + 0.25, 0.2 * j - 0.1),
                            (0.25 * i + 0.25, 0.2 * j + 0.1),
                            (0.25 * i, 0.2 * j + 0.1),
                        ],
                        ink,
                    )
        poly(
            [
                (0.02, -0.86),
                (0.62, -0.86),
                (0.05, -0.14),
                (0.6, -0.14),
                (-0.45, 1),
                (-0.15, 0.14),
                (-0.59, 0.14),
            ],
            oat,
        )
        poly(
            [
                (0.09, -0.8),
                (0.47, -0.8),
                (-0.1, -0.06),
                (0.42, -0.06),
                (-0.31, 0.76),
                (-0.02, 0.06),
                (-0.45, 0.06),
            ],
            sun,
        )


def windbreaker(d):
    d.rectangle((0, 0, 1310, 936), shell)
    for x in (336, 976):

        def band(y, k, c, w=316, x=x):
            d.polygon([(x - w, y - k), (x, y), (x + w, y - k), (x + w, 0), (x - w, 0)], c)

        # Shaped yoke with double topstitching.
        for h, c in [(206, seam_color), (203, sun), (200, shell), (195, seam_color), (192, light)]:
            band(h, 87, c)
        for s in (-1, 1):

            def path(pts, x=x, s=s):
                return [(x + s * a, b) for a, b in pts]

            for h, c in [(0, seam_color), (4, light), (7, ink)]:
                d.polygon(
                    path(
                        [
                            (327, 179),
                            (248 + h, 320),
                            (214 + h, 486),
                            (159 + h, 758),
                            (188 + h, 816),
                            (327, 835),
                        ]
                    ),
                    c,
                )
            d.polygon(path([(325, 439), (232, 636), (193, 758), (209, 758), (325, 595)]), steel)
            d.polygon(path([(325, 324), (265, 387), (242, 451), (325, 379)]), oat)
            d.polygon(path([(325, 397), (236, 473), (231, 491), (325, 419)]), sun)
            for y in range(244, 740, 9):
                d.line(
                    path([(151 + (740 - y) * 0.2, y), (150 + (740 - y) * 0.2, y + 4)]),
                    '#db3920',
                    2,
                )
    # Shell hem ribbing and front storm placket.
    for y, c in [(780, seam_color), (783, light), (789, ink), (800, steel), (804, ink), (859, black)]:
        d.rectangle((0, y, 1309, 930), c)
    for x in range(0, 1306, 5):
        d.line((x, 805, x, 857), '#292e41', 1)
    for x, c in [(23, seam_color), (20, light), (18, shell), (13, black)]:
        d.rectangle((336 - x, 0, 336 + x, 886), c)
    emblem(d, 976, 395, 139)
    emblem(d, 445, 282, 55)
    # Woven size tab.
    d.rectangle((166, 723, 227, 759), ink)
    d.rectangle((173, 731, 187, 750), sun)
    for i in range(3):
        d.line((192, 734 + 6 * i, 220 - 3 * i, 734 + 6 * i), oat, 2)
    d.rectangle((1320, 0, 2020, 925), shell)
    for delta, c in [
        (0, seam_color),
        (4, light),
        (9, ink),
        (21, oat),
        (80, ink),
        (91, sun),
        (103, ink),
        (199, steel),
        (203, ink),
    ]:
        d.polygon(
            [
                (1320, 318 + delta),
                (1450, 280 + delta),
                (1668, 232 + delta),
                (1850, 288 + delta),
                (2020, 318 + delta),
                (2020, 905),
                (1320, 905),
            ],
            c,
        )
    for x0, x1 in [(1320, 1505), (1831, 2024)]:
        d.polygon([(x0, 500), (x1, 474), (x1, 657), (x0, 748)], steel)
    for i in range(3):
        x = 1611 + 29 * i
        d.polygon([(x, 735), (x + 17, 735), (x + 42, 697), (x + 25, 697)], oat if i < 2 else shell)
    for x, c in [(146, black), (141, steel), (137, black)]:
        d.rounded_rectangle((1668 - x, 417, 1668 + x, 641), 42, fill=c)
    for i in range(4):
        d.rounded_rectangle((1554, 441 + 46 * i, 1782, 479 + 46 * i), 17, fill='#272d40')


def plaid(d):
    for y in range(0, 935, 10):
        for x in range(0, 2015, 10):
            k = int(x % 120 < 60) + int(y % 120 < 60)
            d.rectangle((x, y, x + 9, y + 9), ['#ca4636', '#852c38', '#371d30'][k])
    for i in range(0, 2015, 120):
        for shift, width, color in [
            (12, 6, '#341827'),
            (48, 6, '#341827'),
            (87, 2, '#eac29b'),
            (94, 2, '#f69563'),
        ]:
            x = i + shift
            d.line((x, 0, x, 935), color, width)
            if x < 935:
                d.line((0, x, 2015, x), color, width)
    d.rectangle((323, 0, 348, 447), '#792435')
    for x in [323, 348]:
        d.line((x, 0, x, 447), '#4e172b', 3)
    d.rectangle((0, 706, 1310, 935), shell)


def athletic(d):
    # The horizontal coordinate wraps the torso, with fronts at 336 and backs at 976.
    jersey = name == 'jules'
    d.rectangle((0, 0, 1310, 936), shell)
    if jersey:
        for y in range(0, 935, 8):
            for x in range(4 if y % 16 else 0, 1305, 8):
                d.ellipse((x, y, x + 2, y + 3), '#da9119')
    for x in (336, 976):
        front = x == 336
        for s in (-1, 1):

            def path(pts, s=s, x=x):
                return [(x + s * a, b) for a, b in pts]

            for w, col in [(0, ink), (12, sun if jersey else '#2dd0bb'), (22, ink)]:
                d.polygon(path([(320, 322), (263 + w, 386), (196 + w, 781), (230 + w, 934), (320, 934)]), col)
        if jersey:
            # Double-outline varsity numbers, drawn on a clipped-corner grid.
            y = 295 if front else 252
            for i in range(2):
                center = x + (-73 if i == 0 else 73)

                def badge(hx, hy, c, r=17, cy=y + 141, cx=center):
                    d.polygon(
                        [
                            (cx + sx * a, cy + sy * b)
                            for sx, sy in [(1, 1), (-1, 1), (-1, -1), (1, -1)]
                            for a, b in (
                                [(hx, hy - r), (hx - r, hy)] if sx == sy else [(hx - r, hy), (hx, hy - r)]
                            )
                        ],
                        c,
                    )

                for inset, c in [(0, cream), (6, ink)]:
                    badge(65 - inset, 141 - inset, c, 24)
                for offset in [0] if i == 0 else [-65, 65]:
                    badge(25, 96 if not i else 35, cream, 7, y + 141 + offset)
                    badge(19, 90 if not i else 29, shell, 6, y + 141 + offset)
            emblem(d, x, 235 if front else 195, 38)
            for h, c in [(825, ink), (841, cream), (848, ink)]:
                d.rectangle((x - 320, h, x + 320, 928), c)
            d.rectangle((x + 108, 747, x + 194, 804), ink)
            d.rectangle((x + 115, 753, x + 187, 798), cream)
            d.rectangle((x + 121, 761, x + 143, 790), sun)
        else:
            for j, color in enumerate((ink, '#13ab9c', '#31cdb8')):
                top = [(x + u, 540 + 38 * j + 55 * sin(u / 83)) for u in range(-214, 215)]
                d.polygon(top + [(x + 215, 850), (x - 214, 850)], color)
            emblem(d, x, 323 if front else 375, 80 if front else 115)
    if not jersey:
        d.rectangle((0, 742, 1310, 935), ink)
        d.rectangle((0, 730, 1310, 742), sun)


def pullover(d):
    d.rectangle((0, 0, 1310, 934), shell)
    # Knit ombre across the lower back with a constellation of stars.
    for y in range(330, 799):
        fade = (y - 330) / 469
        color = tuple(int(a + (b - a) * fade) for a, b in zip((167, 129, 221), (121, 78, 188)))
        d.line((0, y, 1308, y), color)
    d.rectangle((0, 798, 1309, 934), '#2c1f44')
    for x, y, r in [(433, 350, 77), (855, 393, 76), (1142, 289, 54), (906, 461, 27)]:
        emblem(d, x, y, r)


cream = '#fff4e2'


def iris():
    """Shared corneal atlas tile with limbal ring, radial fibres and two catchlights."""
    y, x = np.mgrid[-170:170, -300:300]
    r = np.hypot(x, y) / 98
    a = np.arctan2(y, x)
    fibres = 0.11 * sin(57 * a + 4 * r) + 0.064 * sin(113 * a - 3 * r) + 0.055 * sin(28 * a + 9 * r)
    light = 0.86 + 0.55 * ease(y, -40, 50) + fibres
    tint = rgb(face.iris) * light[..., None]
    tint = mix(tint, rgb('ffd187'), 0.34 * np.exp(-(((r - 0.59) / 0.095) ** 2)))
    tint = mix(tint, rgb('211525'), ease(r, 0.81, 0.96))
    tint = mix(tint, rgb('170e1c'), ease(r, 0.52, 0.48))
    tint = mix(tint, rgb('ffffff'), ease(r, 0.985, 1.03))
    tint = mix(tint, rgb('aac8eb'), 0.21 * ease(y, -9, -41) * ease(r, 1, 0.87))
    for cx, cy, radius in ((-32, -31, 19), (39, 31, 8)):
        tint = mix(tint, rgb('ffffff'), ease(np.hypot(x - cx, y - cy), radius + 3, radius - 2))
    return np.clip(tint, 0, 255).astype('u1')


def bake():
    if mascot:
        from mascot_shapes import bake_maps
        bake_maps()
        return
    im = Image.new('RGB', (size, size), 'white')
    d = ImageDraw.Draw(im)
    if look:
        from insignia import print_fabric

        print_fabric(d)
    else:
        {'breakwater': windbreaker, 'mira': athletic, 'soren': plaid, 'hana': pullover, 'jules': athletic}[
            name
        ](d)
    # Thin-walled ripstop. The broad colour masses stay intact at chase distance.
    pix = np.array(im)
    rng = np.random.default_rng(23)
    value = rng.normal(0, 3, pix[:934].shape[:2])
    value[::17] += 4
    value[:, ::17] += 4
    pix[:934] = np.clip(pix[:934].astype(float) + value[:, :, None], 0, 255)
    # Directional fibre along the twists and finer, warmer skin grain.
    yy, xx = np.indices((390, 420))
    hair = 234 + 9 * sin(0.61 * xx + 0.078 * yy + 1.3 * sin(0.062 * yy)) + rng.normal(0, 8, xx.shape)
    pix[1100:1490, 1500:1920] = np.clip(hair, 180, 255)[:, :, None]
    grain = rng.normal(0, 3.8, (740, 1300))
    pix[1000:1740, :1300] = np.clip(251 + grain, 226, 255)[:, :, None]
    pix[1542:1882, 1360:1960] = iris()
    Image.fromarray(pix).save(folder / 'shell.jpg', quality=94, subsampling=0)
    # Stitch relief, subtle diagonal warp and roughness variation.
    relief = np.zeros((1024, 1024), 'f')
    relief[:466] = np.asarray(im.resize((1024, 1024)).convert('L'))[:466] / 470
    yy, xx = np.indices((466, 1024))
    relief[:466] += np.cos((xx + yy) * 2.2) * 0.049 + np.sin((xx - yy) * 2.2) * 0.029
    relief[500:870, :650] = grain[::2, ::2] * 0.012
    relief[550:745, 750:960] = hair[::2, ::2] * 0.014
    dy, dx = np.gradient(relief)
    normal = unit(vec(-dx, dy, 1))
    Image.fromarray(np.rint(127.5 + 127.5 * normal).astype('u1')).save(folder / 'grain.png')
    rough = Image.new('RGB', (512, 512), (0, 185, 0))
    rd = ImageDraw.Draw(rough)
    rd.rectangle((0, 0, 511, 231), (0, 163, 0))
    # R and B mask the warm skin fill and hair sheen in runnerMaterial.js.
    rd.rectangle((0, 246, 326, 436), (255, 177, 0))
    rd.rectangle((498, 471, 511, 486), (255, 189, 0))
    rd.rectangle((340, 385, 490, 470), (0, 108, 0))
    rd.rectangle((365, 268, 486, 376), (0, 158, 255))
    rd.rectangle((485, 492, 495, 507), (0, 84, 0))
    rough.save(folder / 'finish.png')
