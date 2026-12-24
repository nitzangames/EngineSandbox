"""Head-bound styles, kept inside the studio's duck and roll envelope."""

import numpy as np
from mesh import along, cord, ease, mix, oval, patch, power, profile, rgb, unit, vec
from numpy import cos, pi, sin
from portrait import gold, hair, skull, twists
from scipy.interpolate import CubicSpline
from style import face, look, name

light = rgb(face.glint)


def cap(sides, nape, waves):
    # A continuous scalp under the individual locks. Raise the hairline at
    # the temples and pull the ridges toward the crown.
    t = along(-pi, pi, 97)
    h = along(0, 1, 16)[:, None]
    line = np.interp(
        abs(t), [0, 0.64, 1.17, 1.4, 1.65, 2.05, pi], [1704, 1708, 1677, sides, sides + 12, nape + 28, nape]
    )
    lat = np.arcsin((line - 1666) / 126)
    a = lat + (pi / 2 - lat) * h
    ripple = cos(waves * (t + 0.18 * sin(h * pi)))
    r = cos(a) * (1.032 + 0.014 * ripple) * (0.92 + 0.08 * ease(h, 0, 0.12))
    points = vec(89 * sin(t) * r, 1666 + 121 * sin(a), -11 + 106 * cos(t) * r)
    # Seat the hairline slightly under the scalp, then turn its lip out.
    y = points[:, :, 1]
    width, front, back = profile(skull, y)
    edge = np.interp(h, [0, 0.067, 0.14], [-2, 4, 7])
    base = vec(
        (width + edge) * sin(t), y, (front + back) / 2 + ((front - back) / 2 + edge) * power(cos(t), 0.78)
    )
    points = mix(base, points, ease(h, 0.12, 0.46))
    patch(points, mix(hair, light, 0.13 + 0.07 * ripple), 'head', vec(1700 + 54 * t, 1120 + 340 * h))


def knots():
    cap(1642, 1584, 24)
    for s in (-1, 1):
        for j in range(4):
            y = 1711 + j * 12
            sweep(
                [
                    (s * 2, y, 86 - j * 8),
                    (s * 29, y + 4, 83 - j * 11),
                    (s * (57 - j * 2), y + 10, 61 - j * 10),
                    (s * (72 - j * 2), y + 12, 28 - j * 11),
                    (s * 71, 1741, -53),
                ],
                [2, 11, 12, 8, 1],
                0.28 + 0.05 * j,
                [0, 1, 0],
                0.53,
                m=16,
            )
        center = np.array([s * 77, 1743, -48])
        oval(center, [45, 43, 44], hair, 'head', 24, 12)
        # Coils wrap around a centre part, held at the base with brass bands.
        for i, a in enumerate(along(0, pi, 11)[:-1]):
            t = along(0, 2 * pi, 21)
            q = vec(sin(t) * cos(a), cos(t), sin(t) * sin(a))
            cord(
                center + q * [43, 40, 41],
                8 + i % 3,
                mix(hair, light, 0.24 + 0.21 * (i % 2)),
                'head',
                n=7,
                ref_axis=(-sin(a), 0, cos(a)),
            )
        a = along(0, 2 * pi, 33)
        cord(
            vec(s * (49 + 27 * cos(a)), 1724 - 23 * cos(a), -38 + 38 * sin(a)),
            4,
            gold,
            'head',
            ref_axis=(s, 1, 0),
        )
        cord(
            [(s * 64, 1692, 55), (s * 75, 1666, 47), (s * 80, 1630, 33), (s * 77, 1611, 39)],
            [9, 8, 4, 0.3],
            hair,
            'head',
            m=15,
        )


def sweep(control, radius, tint, broad, depth=0.62, n=10, m=18):
    """Sweep a tapered lock. The cross section turns along the strand."""
    t = along(0, 1, m)
    a = along(-pi, pi, n + 1)
    spline = CubicSpline(along(0, 1, len(control)), control)
    centre, tangent = spline(t), unit(spline(t, 1))
    b = unit(np.cross(broad, tangent))
    w = np.cross(tangent, b)
    r = profile(list(zip(along(0, 1, len(radius)), radius)), t)[0]
    flutes = cos(a * 3 + t[:, None] * 4)
    q = w[:, None] * sin(a)[:, None] + b[:, None] * depth * cos(a)[:, None]
    q = centre[:, None] + q * (r[:, None] * (1 + 0.062 * flutes))[..., None]
    sheen = tint + 0.08 * flutes + 0.09 * sin(t[:, None] * pi)
    patch(q, mix(hair, light, sheen), 'head', vec(1700 + 54 * a, 1120 + 340 * t[:, None]), ao=0.64)


def bob():
    cap(1638, 1588, 19)
    # Rounded stacked layers, undercurled ends and a swept asymmetric fringe.
    for i, t in enumerate(along(0.85, 2 * pi - 1.08, 22)):
        end = 1552 + 24 * cos(t) + 9 * sin(2.35 * i) - 24 * (i == 0)
        angles = t + np.array([0.16, 0.02, -0.1, -0.09, -0.03, 0.065, 0.18])
        r = np.array([0.11, 0.65, 0.94, 1.03, 1.03, 0.99, 0.82])
        path = vec(
            89 * sin(angles) * r,
            [1768, 1757, 1714, 1659, end + 53, end + 16, end],
            -12 + 103 * cos(angles) * r,
        )
        sweep(
            path, [7, 17, 22, 21, 19, 12, 0.4], 0.17 + 0.09 * sin(4.5 * i), [cos(t), 0, -sin(t)], 0.64, m=19
        )
    for i in range(6):
        j = 10 * i + 2 * sin(2.4 * i)
        path = [
            (-47 + j * 0.23, 1712 + j * 0.61, 55 - j),
            (-20, 1720 + j, 88 - j * 0.92),
            (19 + j * 0.22, 1709 + j * 1.21, 96 - j),
            (63, 1694 + j * 1.05, 75 - j),
            (83, 1648 + j * 1.1, 55 - j * 0.8),
            (71 + j * 0.37, 1570 + j, 55 - j),
        ]
        sweep(path, [1, 12, 16, 17, 11, 0.5], 0.22 + 0.10 * sin(i * 2.3), [0, 1, -1], 0.68, m=21)
    sweep(
        [(-41, 1718, 69), (-16, 1705, 96), (28, 1693, 100), (57, 1682, 79), (67, 1657, 65)],
        [5, 7, 5, 3, 0.3],
        0.38,
        [0, 1, -1],
        0.55,
        m=15,
    )
    for i in range(2):
        cord(
            [(-71, 1699 - 9 * i, 70), (-84, 1693 - 9 * i, 56), (-92, 1687 - 9 * i, 36)],
            [2.4, 3.4, 2.4],
            gold,
            'head',
            ref_axis=(1, 0, 0),
        )


def wave():
    cap(1641, 1592, 28)
    # Swept-back sides and a side part with a large forelock.
    for s in (-1, 1):
        for i in range(6):
            h = 1658 + 9 * i
            sweep(
                [
                    (s * 68, h, 44),
                    (s * (81 - 0.8 * i), h + 12, 22),
                    (s * (83 - 0.8 * i), h + 14, -21),
                    (s * 60, h - 4, -76),
                ],
                [3, 11, 11, 1],
                0.44 - i * 0.051,
                [0, 1, 0],
                0.58,
                m=12,
            )
    for i, u in enumerate(along(0, 1.26, 14)):
        # Keep the crown below 1.28 m during lateral and backward crouch steps.
        h = 1701 + 47 * sin(u * 2.25)
        path = [
            (-61 + 16 * u, 1691 + 44 * sin(pi * min(1, u)), 50 - 115 * u),
            (-45 + 16 * u, h + 7, 80 - 134 * u),
            (1 + 10 * u, h + 24, 96 - 153 * u),
            (58 - 20 * u, h + 26, 67 - 136 * u),
            (81 - 25 * u, h - 6, 18 - 98 * u),
            (76 - 48 * u, h - 34, -47 - 36 * u),
        ]
        sweep(path, [2, 19, 23, 20, 12, 0.5], 0.24 + 0.09 * sin(i * 2.71), [0, 1, -0.68], 0.76, n=12, m=20)
    sweep(
        [(-51, 1717, 67), (-29, 1709, 89), (3, 1709, 94), (46, 1724, 88), (76, 1710, 53), (84, 1689, 21)],
        [4, 8, 10, 10, 7, 0.3],
        0.37,
        [0, 1, -1],
        0.62,
        m=21,
    )
    sweep(
        [(-49, 1718, 67), (-32, 1706, 91), (-29, 1691, 94), (-16, 1682, 93)],
        [2, 6, 3, 0.1],
        0.42,
        [1, 0, 0],
        0.7,
        m=14,
    )


def curls():
    # Interleaving, curled tufts with uneven lengths and warm sunlit tips.
    rng = np.random.default_rng(24)
    oval([0, 1728, -12], [87, 53, 95], hair, 'head', 24, 12)
    for k, count in enumerate([21, 19, 17, 14, 9, 4, 1]):
        for i in range(count):
            t = 2 * pi * (i + 0.4 * k) / count + rng.uniform(-0.125, 0.125)
            a = k * pi / 12
            n = vec(sin(t) * cos(a), sin(a), cos(t) * cos(a))
            right = vec(cos(t), 0, -sin(t))
            up = np.cross(n, right)
            center = n * [79, 63, 92] + [0, 1709, -11] + rng.uniform(-5, 5, 3)
            center[1] += (6 * cos(3 * t) + 3 * sin(7 * t)) * cos(a)
            length = rng.uniform(8, 15)
            angle = along(-pi * 0.7, pi * 0.95, 10)[:, None]
            v = along(0, 1, 10)[:, None]
            spine = (
                center + n * (2 + length * cos(angle)) + up * (length * sin(angle)) + right * (23 * v - 11)
            )
            a = along(-pi, pi, 9)
            radial = n * cos(angle) + up * sin(angle)
            b = unit(np.cross(radial, np.gradient(spine, axis=0)))
            width = (10 + 3 * sin(pi * v)) * (1 - 0.81 * ease(v, 0.66, 1))
            tube = radial[:, None] * cos(a)[:, None] + b[:, None] * sin(a)[:, None]
            points = spine[:, None] + tube * (width * (1 + 0.09 * cos(3 * a + 9 * v)))[..., None]
            tint = rng.uniform(0.48, 0.99) * ease(k, -0.32, 2.25)
            tone = mix(hair, light, 0.065 + tint * ease(v, 0.09, 0.47) * (0.75 + 0.22 * cos(a)))
            patch(points, tone, 'head', vec(1700 + 54 * a, 1120 + 340 * v), flip=True, ao=0.65)


def style():
    if look:
        from headwear import sculpt

        sculpt()
        return
    {'breakwater': twists, 'mira': knots, 'soren': wave, 'hana': bob, 'jules': curls}[name]()
