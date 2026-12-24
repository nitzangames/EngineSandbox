"""Face planes, eyelids, mouth, haircut and ear details for the runner."""

import numpy as np
from mesh import (
    along,
    blink,
    cord,
    ease,
    mix,
    oval,
    patch,
    pieces,
    power,
    profile,
    rgb,
    skin_uv,
    unit,
    vec,
    weights,
)
from numpy import cos, exp, pi, sin
from physique import build
from scipy.interpolate import CubicSpline
from style import face as palette
from style import female, look, mascot, name, original

skin_tone = rgb(palette.skin)
honey = rgb(palette.highlight)
shadow = rgb(palette.shadow)
lip = rgb(palette.lip)
beard = rgb('352229')
hair = rgb(palette.hair)
gold = rgb('ffbc4a')


def gauss(x, center, width):
    return exp(-(((x - center) / width) ** 2))


# The jaw and cranium are different widths in profile. The lower sections
# sweep back from the chin. Pair the cheek and orbit fields across the nose.
skull = [
    (1532, 8, 72, 56),
    (1536, 25, 85, 25),
    (1544, 41, 91, -18),
    (1558, 57, 93, -52),
    (1579, 68, 89, -72),
    (1602, 74, 92, -88),
    (1625, 81, 95, -100),
    (1642, 82, 95, -106),
    (1655, 81, 94, -110),
    (1677, 82, 98, -112),
    (1695, 82, 96, -110),
    (1716, 77, 88, -105),
    (1746, 66, 68, -82),
    (1766, 40, 39, -60),
    (1778, 2, -4, -8),
]


# Keep the eyelids, irises and lips sampled from the same changing surface.
jaw_width, chin_lift, nose_scale, nose_width = (
    look.profile
    if look
    else {
        'jules': (1.02, 6, 0.94, 1.19),
        'mira': (0.91, 9, 0.85, 1.07),
        'hana': (0.84, 12, 0.75, 0.88),
        'soren': (1.14, 0, 1.14, 1),
        'breakwater': (1.0, 3, 1.02, 1.04),
    }['breakwater' if mascot else name]
)
skull = [
    (h + chin_lift * ease(h, 1598, 1532), w * (1 + (jaw_width - 1) * ease(h, 1635, 1544)), f, b)
    for h, w, f, b in skull
]


def face(x, y):
    width, front, back = profile(skull, y)
    u = abs(x)
    z = (front + back) / 2 + (front - back) / 2 * np.maximum(0, 1 - (u / width) ** 2) ** 0.39
    orbit = gauss(u, 34, 21) * gauss(y, 1648, 14)
    cheek = gauss(u, 44, 22) * gauss(y, 1623, 19)
    brow = gauss(u, 33, 27) * gauss(y, 1663 + 0.13 * u, 11)
    bridge = x / nose_width
    nose = (
        14 * gauss(y, 1640, 30) * gauss(bridge, 0, 11)
        + 19 * gauss(y, 1619, 10) * gauss(bridge, 0, 12)
        + 12 * gauss(abs(bridge), 13, 6) * gauss(y, 1614, 7)
        + 3 * gauss(bridge, 0, 4) * gauss(y, 1611, 5)
    )
    return z + (
        nose * nose_scale
        + (6.7 if female else 5.5) * cheek
        + (3 if female else 5) * brow
        - 6 * orbit
        + 8 * gauss(y, 1588, 20) * gauss(x, 0, 29)
        + 1.3 * gauss(u, 5, 3) * gauss(y, 1599, 7)
        - 2.8 * gauss(y, 1572, 5) * gauss(x, 0, 17)
        - 2.4 * gauss(u, 30, 5) * gauss(y, 1588, 6)
    ) * ease(width - u, 0, 14)


def eyes(s):
    # A single curved cornea and painted iris, cropped exactly by the lids.
    # Centre the irises slightly inboard, with both glints facing the same light.
    width, top, bottom, slant = (
        look.eyes
        if look
        else {
            'jules': (19, 8, 6, 1.65),
            'mira': (20, 8.7, 6.7, 2.85),
            'hana': (19.5, 9.3, 7.6, 1.3),
            'breakwater': (18.8, 7.7, 6.5, 1.6),
            'soren': (18.5, 7.4, 6.2, 0.25),
        }[name]
    )

    def contour(t):
        a = np.maximum(0, 1 - t * t) ** 0.76
        mid = 1647 + slant * t
        return mid + top * a * (1 - 0.19 * t), mid - bottom * a, mid - 2 * a

    def lens(x, y):
        u = (abs(x) - 34) / width
        depth = 1 - u * u - ((y - 1647 - slant * u) / 13) ** 2
        return face(x, y) + 1.0 + 6.2 * np.maximum(depth, 0)

    u = along(-1, 1, 25)
    v = along(0, 1, 11)[:, None]
    x = s * (34 + width * u)
    high, low, _ = contour(u)
    y = low + (high - low) * v
    first = len(pieces)
    scale = 10.0 if female else 11.3
    shade = mix(rgb('fff8ed'), rgb('9b777a'), 0.58 * v**3 + 0.3 * u**4)
    patch(
        vec(x, y, lens(x, y)),
        shade,
        'head',
        vec(1660 + scale * (x - s * 32.7), 1712 - scale * (y - 1647.6)),
        flip=s < 0,
        ao=0.16,
    )
    arc = np.sqrt(np.maximum(0, 1 - u * u))
    # Skin rolls, crease, waterline and a tapered sweep of lashes.
    for line, distance, radius, tint in [
        (high, 4.6, 1.0, palette.shadow),
        (high, 2.4, 2.05, skin_tone),
        (low, -2.0, 1.9, mix(skin_tone, honey, 0.55)),
        (low, -0.25, 0.76, palette.lip),
        (high, 0.1, (2.0 if female else 1.34) * (1 + 0.21 * u), palette.brow),
    ]:
        y = line + distance * arc
        cord(vec(x, y, lens(x, y) + 0.15), radius * (arc + 0.11), tint, 'head', n=6, flat=0.9, ao=0.32)
    if female:
        a = along(0.5, 1.27, 11)
        tip = s * (34 + width * a)
        y = contour(a)[0] + 6 * ease(a, 0.67, 1.27)
        cord(vec(tip, y, lens(tip, y) + 0.75), 2.4 * ease(a, 1.3, 0.72), palette.brow, 'head', n=6)

    for i in range(first, len(pieces)):
        vertices = pieces[i][0]
        x, y, z = vertices.T
        upper, lower, closed = contour((abs(x) - 34) / width)
        if first == i:
            target = vec(x, closed, face(x, closed) + 0.45)
        else:
            # Translate each lid with its own edge to preserve thickness.
            y1 = y + closed - (lower if i - first in (3, 4) else upper)
            target = vec(x, y1, z - lens(x, y) + face(x, y1) + 1.4)
        blink[i] = target - vertices


def mouth():
    width, fullness, smile, bias = (
        look.mouth
        if look
        else {
            'jules': (34, 1.18, 4.5, 2.9),
            'mira': (33, 1.24, 5.1, -1.2),
            'hana': (27, 0.92, 6.8, 1.9),
            'soren': (32, 0.91, -0.6, -0.7),
            'breakwater': (31, 1.0, 2.1, -1.9),
        }[name]
    )
    u = along(-1, 1, 35)
    v = along(0, 1, 8)[:, None]
    x = width * u
    line = 1584 + smile * u**2 + bias * u**3 - gauss(u, 0, 0.19) * 1.05
    curve = (1 - u * u) ** 0.8
    for h, color in [(1, lip), (-1, rgb(palette.lower_lip))]:
        depth = 5.6 + 2.5 * gauss(abs(u), 0.24, 0.18) if h > 0 else 7.7
        y = line + h * fullness * v * curve * depth
        z = face(x, y) + curve * (2.6 * (1 - v) + (3.1 if h > 0 else 3.7) * sin(pi * v)) + 0.2
        tint = mix(color, skin_tone, 0.36 * v**4)
        tint = mix(tint, shadow, 0.46 * abs(u) ** 3)
        if h < 0:
            tint = mix(tint, rgb('ffd4b7'), 0.25 * gauss(v, 0.47, 0.2) * gauss(u, -0.12, 0.36))
        patch(vec(x, y, z), tint, 'head', uv=skin_uv, flip=h < 0, ao=0.32)
    cord(vec(x, line, face(x, line) + 2.75 * curve + 0.25), 1.10 - 0.57 * u * u, '401820', 'head', n=6)


def head():
    neck = [
        (1435, 64, 65, -22),
        (1482, 69, 69, -19),
        (1512, 60, 62, -16),
        (1552, 54, 58, -15),
        (1592, 53, 51, -16),
        (1612, 46, 51, -13),
    ]
    v = along(1435, 1612, 16)[:, None]
    w, d, z = profile(neck, v)
    t = along(-pi, pi, 41)
    muscle = gauss(abs(t), 0.36 + 0.009 * (v - 1500), 0.22) * ease(v, 1460, 1510)
    tint = mix(skin_tone, honey, 0.22 * muscle)
    tint = mix(tint, shadow, 0.38 * gauss(t, 0, 1.1) * ease(v, 1490, 1553))
    patch(
        vec((w * build.neck + 4 * muscle) * sin(t), v, z + (d * build.neck + 3 * muscle) * cos(t)),
        tint,
        lambda p: mix(weights('neck'), weights('head'), ease(p[:, 1], 1510, 1586)),
        uv=skin_uv,
        ao=0.67,
    )
    y = np.r_[along(skull[0][0], 1604, 22), along(1606, 1677, 30), along(1680, 1778, 11)][:, None]
    t = along(-pi, pi, 89)
    w, front, back = profile(skull, y)
    # Bias samples to the front to resolve the eyelid and nose.
    t = np.sign(t) * pi * (abs(t) / pi) ** 1.37
    x = w * sin(t)
    u = abs(x)
    z = np.where(cos(t) >= 0, face(x, y), (front + back) / 2 + (front - back) / 2 * power(cos(t), 0.78))
    shade = mix(skin_tone, honey, 0.64 * gauss(x, 0, 61) * gauss(y, 1646, 94))
    shade = mix(shade, rgb(palette.cheek), 0.42 * gauss(y, 1621, 19) * gauss(u, 44, 25))
    shade = mix(
        shade,
        shadow,
        0.69 * gauss(y, 1651, 14) * gauss(u, 33, 23) + 0.4 * gauss(y, 1608, 6) * gauss(x, 0, 17),
    )
    shade = mix(shade, shadow, 0.29 * gauss(y, 1572, 6) * gauss(x, 0, 17))
    shade = mix(
        shade, honey, 0.51 * gauss(u, 46, 15) * gauss(y, 1633, 6) + 0.49 * gauss(x, 0, 8) * gauss(y, 1622, 7)
    )
    shade = mix(shade, rgb(palette.cheek), 0.29 * gauss(x, 0, 17) * gauss(y, 1616, 10))
    # Five-o'clock shadow and a sharply edged short beard.
    stubble = ease(1576 + 0.00014 * u**3 - y, -10, 8) * ease(y, 1607, 1576)
    jaw = ease(1559 + 0.0057 * u * u + 18 * ease(u, 59, 77) - y, -7, 4) * ease(z, -32, 15)
    if original:
        shade = mix(shade, beard, np.maximum(0.45 * stubble, 0.78 * jaw))
    if look and look.facial_hair:
        beard_edge = {
            'full': 1568,
            'trim': 1560,
            'walrus': 1555,
            'stubble': 1552,
            'handlebar': 1548,
            'strip': 1544,
        }[look.facial_hair]
        fade = ease(y, beard_edge + 0.008 * u * u + 7, beard_edge + 0.008 * u * u - 5) * ease(z, -55, 5)
        if look.facial_hair == 'strip':
            fade = gauss(x, 0, 11) * ease(y, 1576, 1568)
        strength = 0.42 if look.facial_hair == 'stubble' else 0.94
        shade = mix(
            shade,
            mix(hair, rgb(palette.glint), 0.14 + 0.08 * cos(x * 1.46 + y * 0.12)),
            np.maximum(fade, 0.27 * stubble) * strength,
        )
    if name == 'soren':
        edge = 1566 + 0.0078 * u**2 + 24 * ease(u, 55, 75)
        whiskers = mix(
            hair, rgb(palette.glint), 0.18 + 0.06 * cos(x * 1.5 + 0.25 * y) + 0.18 * ease(u, 40, 70)
        )
        shade = mix(shade, whiskers, ease(y, edge + 4, edge - 3) * ease(z, -55, 5))
    # Shaved sides fade down behind the ears to a clean nape.
    line = np.interp(
        abs(t),
        [0, 0.65, 0.98, 1.05, 1.14, 1.27, 1.60, 1.94, 2.1, 2.55, pi],
        [1709, 1715, 1700, 1680, 1678, 1638, 1650, 1641, 1616, 1581, 1575],
    )
    fade = ease(y, line - 5, line + 3) * (0.48 + 0.52 * ease(y, line, line + 40))
    shade = mix(shade, hair, fade)
    if original:
        shade = mix(shade, beard, 0.68 * gauss(x, 0, 9) * ease(y, 1577, 1570) * ease(z, 50, 80))
    patch(vec(x, y, z), shade, 'head', vec(635 + t * 192, 1020 + (1780 - y) * 2.75), ao=0.66)
    if name in ('hana', 'pippa', 'kai', 'tess'):
        dots = np.random.default_rng(130)
        for i in range(39):
            a = dots.uniform(-57, 57)
            b = dots.uniform(1616, 1634)
            r = dots.uniform(0.55, 1.22)
            oval([a, b, face(a, b) + 0.08], [r, r, 0.45], 'b96343', 'head', 6, 4, ao=0.1)
    for s in [-1, 1]:
        eyes(s)
        # Angular, swept brows with an asymmetric razor nick.
        bx = np.array([11, 14, 23, 38, 48, 59, 65])
        by = np.array([1661, 1662, 1664, 1669, 1669, 1666, 1662])
        if female:
            by += [4, 4, 5, 6, 5, 2, 0] if name == 'mira' else [6, 6, 5, 3, 2, 0, -1]
        by += 2
        if look:
            by = (
                by
                + np.linspace(-1, 1, len(bx)) * (look.eyes[3] - 1.5) * 2
                + (2 if s * look.mouth[3] > 1.5 else 0)
            )
        if name == 'jules' and s > 0:
            by += [2, 3, 5, 5, 3, 1, 0]
        if name == 'soren':
            by -= [1, 1, 1, 2, 2, 1, 1]
        for start, end in [(11, 42), (45, 65)] if s == 1 and (original or name == 'jules') else [(11, 65)]:
            xx = along(start, end, 12)
            yy = CubicSpline(bx, by)(xx)
            thick = np.interp(xx, bx, [0.7, 4.5, 5, 4, 3.8, 2.6, 0.25])
            cord(
                vec(s * xx, yy, face(xx, yy) + 0.91),
                thick * (0.72 if female else 1.13 if name == 'soren' else 0.94),
                palette.brow,
                'head',
                n=8,
                flat=0.68,
            )
        # Nostrils, tragus, helix, earrings.
        a = along(-1, 1, 10)
        nx = (10 + 4 * a) * nose_width
        ny = 1610.7 + 1.4 * a + 1.3 * (1 - a * a)
        cord(vec(s * nx, ny, face(nx, ny) + 0.22), 1.09 * (1 - a * a) + 0.25, '552529', 'head', n=6)
        oval([s * 81, 1627, -5], [14, 29, 15], skin_tone, 'head', 16, 12, uv=skin_uv)
        oval([s * 90, 1629, 1], [5.4, 18, 10], shadow, 'head')
        cord(
            [
                [s * 88, 1615, 8],
                [s * 94, 1630, 10],
                [s * 94, 1645, 6],
                [s * 89, 1651, -5],
                [s * 87, 1641, -15],
                [s * 88, 1619, -14],
                [s * 86, 1606, -6],
            ],
            [1, 3, 3.7, 3.4, 3.6, 2.7, 0.5],
            skin_tone,
            'head',
            m=18,
            ref_axis=(s, 0, 0),
        )
        if name == 'soren' or (look and not female and name not in ('kai', 'dax', 'ash')):
            continue
        if name == 'mira':
            a = along(0, 2 * pi, 28)
            cord(
                vec(s * (90 + 7 * sin(a)), 1591 + 15 * cos(a), -2 + 12 * sin(a)),
                2.8,
                gold,
                'head',
                ref_axis=(s, 0, -0.5),
            )
        oval([s * 89, 1607, 1], [4.8, 5.25, 5.25], gold, 'head', uv=[1960, 2000])
        oval([s * 91, 1609, 4], [2, 2, 2], 'fff8de', 'head', ao=0.1)
        if s == 1:
            oval([s * 92, 1616, -4], [3, 3, 3], gold, 'head')
    mouth()
    if not original and name != 'soren':
        return
    # Moustache and chin strip.
    for s in [-1, 1]:
        limit = 33 if name == 'soren' else 29
        x = s * along(0, limit, 18)
        y = 1595 - 0.010 * x * x + 1.5 * gauss(abs(x), 9, 8)
        cord(
            vec(x, y, face(x, y) + 1.1),
            np.interp(abs(x), [0, 7, 14, 24, limit], [2.5, 5.4, 5.2, 3.5, 0.42])
            * (1.34 if name == 'soren' else 0.5),
            '55302a' if original else palette.brow,
            'head',
            flat=0.78,
        )


def twists():
    # Slightly flattened, ridged locks fan from the crown. Give each a
    # different tip, lean, length and highlight to break the silhouette.
    rng = np.random.default_rng(65)
    first_lock = len(pieces)
    oval([0, 1730, -13], [86, 50, 100], hair, 'head', 32, 17)

    def lock(path, r, copper=False):
        path = np.array(path)
        u = along(0, 1, 9)
        curve = CubicSpline(along(0, 1, len(path)), path)
        c = curve(u)
        d = unit(curve(u, 1))
        a = unit(np.cross(d, [1, 0.1, 0.01]))
        b = np.cross(a, d)
        t = along(-pi, pi, 10)[None, :, None]
        phi = 4 * t + u[:, None, None] * 7
        w = np.interp(u, [0, 0.24, 0.62, 0.82, 0.94, 1], [0.68, 1, 1, 0.94, 0.81, 0.19])[:, None, None]
        q = c[:, None] + r * w * (1 + 0.068 * cos(phi)) * (sin(t) * a[:, None] + cos(t) * b[:, None])
        shade = mix(
            rgb('201924'),
            rgb('5c3b38'),
            (0.40 + 0.24 * cos(phi[:, :, 0]) + rng.uniform(-0.2, 0.16)) * (0.7 + u[:, None] * 0.3),
        )
        if copper:
            shade = mix(shade, rgb('b5673b'), ease(u[:, None], 0.41, 1))
        patch(q, shade, 'head', vec(1550 + (t[:, :, 0] + pi) * 50, 1150 + u[:, None] * 290))

    for k, (count, radius, y, r) in enumerate(
        [
            (21, 0.99, 1699, 13),
            (21, 1.01, 1717, 14),
            (17, 0.91, 1738, 16),
            (13, 0.72, 1751, 18),
            (7, 0.4, 1764, 18),
        ]
    ):
        for i in range(count):
            t = 2 * pi * (i + 0.38 * k) / count + rng.uniform(-0.04, 0.04)
            v = np.array([89 * sin(t), 0, 104 * cos(t)]) * radius
            v[1] = cos(t) * 16 if k == 0 else 0
            c = np.array([0, y + rng.uniform(-6, 6), -12])
            shift = np.array([rng.uniform(7, 15), 0, rng.uniform(-4, 10)])
            drop = rng.uniform(4, 27) + (13 if k == 0 and 0.45 < t < 1 else 0)
            lock(
                [
                    c + 0.6 * v + [0, 12, 0],
                    c + 0.85 * v + [0, 21, 0] + 0.38 * shift,
                    c + v + [0, 12, 0] + 0.75 * shift,
                    c + v * 1.028 + shift + [0, -drop, 0],
                ],
                r * rng.uniform(0.82, 1.13),
                k == 0 and i in (1, 2, 19, 20),
            )
    lock([[0, 1766, -19], [2, 1781, 2], [22, 1786, 17], [49, 1772, 21]], 18)

    # Keep the crown and swept-back tips inside the crouched silhouette.
    for vertices, *_ in pieces[first_lock:]:
        vertices[:, 1] -= ease(vertices[:, 1], 1685, 1773) * 13
        vertices[:, 2] += ease(vertices[:, 2], -52, -102) * 5
