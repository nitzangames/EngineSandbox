"""Sculpt the facial planes, eyelids and mouth into the front of a mascot loft.

The open and closed shapes share the same contour vertices with the surrounding
skin. All triangulation, shading and motion targets are baked in bind space.
"""

from typing import NamedTuple

import numpy as np
from mesh import add, along, blink, ease, mix, patch, pieces, power, rgb, vec
from numpy import pi, sin
from scipy.spatial import Delaunay
from style import mascot, name


class Eyes(NamedTuple):
    y: float
    spacing: float
    radius: float
    upper: float
    lower: float
    tilt: float
    iris: float
    brow: float = 0
    lift: float = 0


class Smile(NamedTuple):
    y: float
    width: float
    rise: float
    opening: float
    tilt: float = 0
    style: str = 'tongue'


class Expression(NamedTuple):
    eyes: Eyes | None
    mouth: Smile | None = None
    # Centre, height, falloff radius and hue of the cheek flush
    blush: tuple | None = None


# In millimetres. Tilt is the change in height from centre to outside corner.
expressions = {
    'banana': Expression(Eyes(1642, 42, 32, 16, 20, 5, 17, 7, 2), Smile(1568, 37, 10, 14, 4, 'teeth')),
    'hotdog': Expression(
        Eyes(1652, 43, 31, 29, 20, -1, 22, -3, 4), Smile(1587, 50, 13, 32, 8), (66, 1600, 23, 'ff9963')
    ),
    'sundae': Expression(
        Eyes(1597, 67, 39, 40, 24, 4, 32, 0, 1), Smile(1546, 38, 10, 21), (103, 1547, 33, 'ff7f9c')
    ),
    'prickles': Expression(
        Eyes(1621, 61, 32, 19, 17, -3, 21, -4, 2),
        Smile(1563, 52, 13, 4, -3, 'crease'),
        (88, 1573, 29, 'ff9e4e'),
    ),
    'kernel': Expression(
        Eyes(1621, 59, 36, 31, 25, 2, 25, -4, 4),
        Smile(1554, 61, 14, 33, -2, 'teeth'),
        (91, 1561, 32, 'ff7846'),
    ),
    'rewind': Expression(Eyes(1635, 70, 25, 37, 33, 0, 20), Smile(1556, 48, 22, 9, 0, 'display')),
    'ribbit': Expression(None, Smile(1547, 134, 16, 35, 5), (141, 1575, 34, 'ff9850')),
    'frog': Expression(Eyes(1690, 96, 53, 41, 37, -1, 42)),
    'pizza': Expression(Eyes(1612, 64, 42, 18, 22, 5, 21, 4, 5), Smile(1535, 72, 12, 36, 15, 'teeth')),
    'orbit': Expression(
        Eyes(1628, 72, 34, 35, 25, 3, 30), Smile(1566, 34, 9, 15, -1), (103, 1573, 30, 'f289e5')
    ),
    'mochi': Expression(
        Eyes(1597, 74, 33, 27, 24, 5, 24), Smile(1523, 46, 11, 4, 0, 'muzzle'), (119, 1516, 26, 'ffae96')
    ),
    'snaps': Expression(Eyes(1654, 69, 42, 20, 19, 10, 23), None),
    'jaw': Expression(None, Smile(1547, 150, 22, 44, 2, 'chomp')),
    'fizz': Expression(Eyes(1626, 62, 38, 32, 21, 5, 25, 5, -5), Smile(1556, 57, 15, 32, -11)),
    'duster': Expression(
        Eyes(1608, 69, 48, 44, 35, 7, 41), Smile(1534, 30, 8, 5, 1, 'crease'), (92, 1543, 27, 'e768ae')
    ),
    'yolk': Expression(
        Eyes(1630, 58, 34, 17, 20, 6, 19, 8, 2), Smile(1565, 44, 10, 15, 9, 'teeth'), (92, 1570, 28, 'ffa031')
    ),
    'bubbles': Expression(Eyes(1629, 72, 45, 39, 32, 1, 32), Smile(1534, 28, 2, 22, 0, 'pout')),
    'radar': Expression(Eyes(1617, 70, 44, 19, 24, 10, 22, 5, 1), Smile(1550, 61, 12, 42, 4, 'fang')),
    'splash': Expression(Eyes(1630, 66, 34, 30, 22, 2, 24, -3), None, (118, 1578, 33, 'ffa136')),
    'bill': Expression(None, Smile(1540, 100, 10, 14, 3, 'bill')),
    'shiitake': Expression(
        Eyes(1563, 58, 25, 24, 16, 1, 21, 0, 2), Smile(1521, 33, 9, 14, 2), (84, 1528, 24, 'ff8562')
    ),
    'bolt': Expression(Eyes(1593, 74, 43, 15, 20, 10, 21, 9, -3), Smile(1519, 54, 12, 19, 10, 'teeth')),
    'bonbon': Expression(Eyes(1621, 67, 32, 31, 22, 4, 26, 2), None),
    'muzzle': Expression(None, Smile(1506, 57, 11, 18, 1, 'buck')),
}


def spot(x, y, width, height):
    return np.exp(-((x / width) ** 2 + (y / height) ** 2))


def iris_tile():
    """Glossy coloured glass with an overhead softbox and one small bounce."""
    y, x = np.mgrid[-170:170, -300:300] / 98.0
    r = np.hypot(x, y)
    iris = rgb(mascot.iris)
    glow = ease(y, -0.68, 0.86)
    base = mix(iris * 0.32, iris * 1.19, glow)
    base = mix(base, rgb('fff3c9'), 0.36 * spot(x, y - 0.69, 0.48, 0.14))
    base = mix(base, rgb('24162c'), ease(r, 0.80, 1))
    if name in ('snaps', 'radar'):
        pupil = np.hypot(x * 1.65, y * 0.84)
    elif name == 'ribbit':
        pupil = np.hypot(x * 0.80, y * 1.40)
    else:
        pupil = r
    radius = 0.76 if name in ('mochi', 'shiitake', 'duster', 'sundae', 'splash', 'bonbon') else 0.64
    base = mix(base, rgb('120f21'), ease(pupil, radius + 0.03, radius - 0.03))
    base = mix(base, rgb('8cbbea'), 0.29 * spot(x + 0.24, y + 0.45, 0.63, 0.29))
    for cx, cy, size in [(-0.31, -0.31, 0.192), (0.31, 0.34, 0.084)]:
        dx, dy = x - cx, y - cy
        if name == 'orbit':
            dist = (np.sqrt(abs(dx)) + np.sqrt(abs(dy))) ** 2 * 0.53
        else:
            dist = np.hypot(dx, dy)
        base = mix(base, rgb('ffffff'), ease(dist, size + 0.024, size - 0.02))
    return np.clip(mix(base, rgb('fffef9'), ease(r, 0.97, 1.02)), 0, 255).astype('u1')


class Face:
    def __init__(self, form, part):
        self.form = form
        self.part = part
        self.eye, self.mouth, self.blush = expressions[part]
        self.sides = (-1, 1)
        if part == 'frog':
            # Each raised lobe carries just one eye.
            center = form.section(self.eye.y)[3]
            self.sides = (1,) if center > 0 else (-1,)
        self.flat = part in ('rewind', 'fizz')
        self.ink = rgb(
            {
                'snaps': '284321',
                'banana': '4a2020',
                'ribbit': '35511b',
                'prickles': '19472a',
                'bonbon': '53173d',
                'hotdog': '722224',
                'bolt': '28204e',
                'pizza': '772a1a',
                'yolk': '752d14',
            }.get(part, '27142b')
        )

    def relief(self, x, y):
        """Shape the socket, zygomatic arch, smile creases and muzzle."""
        if self.flat:
            return 0
        u = abs(x)
        e = self.eye
        z = 0
        if e:
            dx = u - e.spacing
            dy = y - e.y - e.lift * np.sign(x) - e.tilt * dx / e.radius
            scale = e.radius / 36
            z -= scale * 9 * spot(dx, dy, e.radius * 1.04, e.upper * 1.32)
            z += (
                scale
                * (12 if self.part in ('snaps', 'radar', 'bolt') else 7)
                * spot(dx, dy - e.upper - 10, e.radius * 1.05, 17)
            )
            z += scale * 8 * spot(dx - 9, dy + e.lower + 15, e.radius * 1.3, 24)
            z += scale * 5 * spot(x, y - e.y + 12, 0.48 * e.spacing, e.lower * 1.8)
        if self.mouth:
            m = self.mouth
            line = m.y + m.rise * (u / m.width) ** 2 + m.tilt * x / m.width
            z -= 5 * spot(u - m.width, y - line, 13, 10)
            z += 5 * spot(x, y - line + m.opening + 9, m.width * 0.9, 14)
            if self.part == 'mochi':
                z += 19 * spot(u - 26, y - 1537, 41, 29)
            if self.part == 'bubbles':
                z += 17 * spot(x, y - 1528, 54, 34)
            if self.part == 'bill':
                z += 10 * spot(x, y - 1553, 81, 19)
        w, _, _, cx = self.form.section(y)
        return z * ease(w - abs(x - cx), 0, 18)

    def surface(self, x, y, offset=0):
        return self.form.face(x, y, offset + self.relief(x, y))

    def color(self, x, y):
        width, _, _, center = self.form.section(y)
        angle = np.arcsin(power(np.clip((x - center) / np.maximum(0.0001, width), -1, 1), 1 / self.form.e))
        color = self.form.shade(y, angle)
        u = abs(x)
        if self.eye and not self.flat:
            e = self.eye
            dx = u - e.spacing
            dy = y - e.y - e.lift * np.sign(x) - e.tilt * dx / e.radius
            shadow = spot(dx, dy - 1, e.radius * 1.35, e.upper * 1.68)
            color = mix(color, self.ink, 0.24 * shadow)
            color = mix(color, rgb('fff4c2'), 0.13 * spot(dx + 2, dy + e.lower + 19, e.radius, 13))
        if self.part == 'mochi':
            a, b = u - 84, y - 1587
            r = np.hypot((a * 0.94 + b * 0.34) / 59, (b * 0.94 - a * 0.34) / 68)
            color = mix(color, rgb('2e2033'), ease(r, 1.08, 0.89))
        if self.part == 'duster':
            r = np.hypot((u - 69) / 62, (y - 1607) / 65)
            color = mix(color, rgb('57ceb8'), ease(r, 1.17, 0.82))
        if self.blush:
            cx, cy, w, col = self.blush
            color = mix(color, rgb(col), 0.61 * spot(u - cx, y - cy, w, 0.63 * w))
        if self.part == 'jaw':
            color = mix(rgb('d9e97d'), color, ease(y, 1508, 1550))
        if self.part == 'bill':
            color = mix(color, rgb('dd5122'), ease(y, 1539, 1523))
        return color

    def build(self, h, t):
        holes = []
        if self.eye:
            for side in self.sides:
                holes.append(self.eyelid(side))
        if self.mouth:
            holes.append(self.smile())
        self.fill(h, t, holes)

    def eyelid(self, s):
        e = self.eye
        # Almond ends soften into rounder corners on the younger expressions.
        u = sin(along(-pi / 2, pi / 2, 25))
        x = e.spacing * s + e.radius * u
        mid = e.y + s * e.lift + s * e.tilt * u
        arch = np.maximum(0, 1 - u * u)
        rounded = self.part in ('duster', 'shiitake', 'orbit', 'sundae', 'frog', 'bubbles', 'mochi')
        top = arch ** (0.51 if rounded else 0.69) * (1 - 0.09 * s * u)
        bottom = arch ** (0.55 if rounded else 0.72)
        if self.part == 'rewind':
            top = bottom = arch**0.30
        if self.part in ('snaps', 'pizza', 'bolt', 'banana', 'radar', 'yolk'):
            top = arch**0.89
        high = mid + e.upper * top
        low = mid - e.lower * bottom
        closed = mid - 3 * bottom
        lip = arch**0.55
        wall = 5 if self.part == 'rewind' else 11
        edge = 0 if self.part == 'rewind' else (0.4 if self.flat else -1.2)
        depth = self.eye.radius * (0.035 if self.flat else 0.29)
        surface = self.surface
        # A single common target for the two eyelid margins and the cornea.
        shut = surface(x, closed, (depth + edge) * lip)
        v = along(0, 1, 13)[:, None]
        y = low + v * (high - low)
        lens = surface(x, y, lip * (edge + 4 * v * (1 - v) * depth))
        eyeball = mix(rgb('fff6df'), rgb('886e80'), 0.52 * v**4 + 0.32 * u**4)
        scale = 98 / e.iris
        uv = vec(
            1660 + scale * (e.radius * u + s * 0.09 * e.radius),
            1712 - scale * (y - e.y - e.lift * s - 0.05 * e.radius),
        )
        if self.part == 'rewind':
            uv = vec(u * 0 + 1400, y * 0 + 1600)
            eyeball = mix(rgb('3ee5ff'), rgb('ecffff'), v)
        patch(lens, eyeball, 'head', uv, ao=0.14)
        blink[len(pieces) - 1] = (shut - lens).reshape(-1, 3)
        edges = []
        # The tall frog sockets have a fixed outer crease at the crown.
        motion = [1, 0.95, 0.93, 0.74, 0.42, 0.20, 0]
        if self.part == 'frog':
            motion = [1, 0.95, 0.93, 0.79, 0.61, 0, 0]
        for sign, opening in [(1, high), (-1, low)]:
            outer = opening + sign * wall * (1.25 if sign == 1 else 1) * lip
            edges.append(outer)
            if self.part == 'rewind':
                # Dark glass panels slide over the cyan pixels as they dim.
                rows = np.vstack([opening, outer])
                panel = surface(x, rows)
                patch(panel, self.color(x, rows), 'head', flip=sign < 0, ao=0.14)
                blink[len(pieces) - 1] = np.stack([shut - panel[0], np.zeros_like(panel[1])]).reshape(-1, 3)
                continue
            thick = (3.2 if sign == 1 else 1.3) * lip
            if sign == 1 and self.part in ('sundae', 'orbit', 'radar', 'bonbon', 'fizz'):
                thick *= 1.25 + 0.72 * s * u
            margin = opening + sign * thick
            # Both the fold and lash taper out at the canthus. Give the lower
            # waterline a warm reflected colour instead of a heavy black rim.
            skin = self.color(x, outer)
            rim = mix(skin, self.ink, 0.94 if sign == 1 else 0.60)
            light = mix(skin, rgb('fff8cd'), 0.17 if sign < 0 else 0.07)
            fold = mix(skin, self.ink, 0.32 if sign == 1 else 0.12)
            thickness = 0.24 if self.flat else 1
            levels = [
                (opening, edge, rim),
                (margin, 1.1, rim),
                (margin, 2.2, light),
                (0.72 * margin + 0.28 * outer, 3.5, light),
                (0.36 * margin + 0.64 * outer, 1, skin),
                (0.19 * margin + 0.81 * outer, -0.35, fold),
                (outer, 0, skin),
            ]
            opened = []
            target = []
            for j, (row, d, _) in enumerate(levels):
                opened.append(surface(x, row, d * lip * (thickness if j else 1)))
                k = motion[j]
                if not k:
                    target.append(opened[-1])
                    continue
                end = row + (closed - opening) * k
                offset = (depth + edge) * k + [0, 1, 1.7, 2.5, 1, 0][j] * thickness
                target.append(surface(x, end, lip * offset))
            # Match the external seam exactly. Only the open interior moves.
            p = np.array(opened)
            patch(p, np.array([c for _, _, c in levels]), 'head', flip=sign < 0, ao=0.48)
            blink[len(pieces) - 1] = (np.array(target) - p).reshape(-1, 3)
        if e.brow:
            self.eyebrow(s)
        return x, edges[0], edges[1]

    def eyebrow(self, s):
        e = self.eye
        u = along(-1, 1, 19)
        x = s * (e.spacing + e.radius * 0.94 * u)
        y = e.y + e.lift * s + e.upper + 19 + (e.brow + 0.54 * e.tilt) * u + 5 * (1 - u * u)
        width = 6.8 if self.part in ('yolk', 'banana', 'pizza', 'bolt') else 4.4
        width *= np.maximum(0, 1 - u * u) ** 0.51 * (1 - 0.58 * u)
        v = along(-1, 1, 7)[:, None]
        # Ends sink into the brow ridge, with a softened bevel across the crest.
        p = self.surface(x, y + v * width, -1.1 + width * 0.78 * (1 - v * v))
        patch(p, mix(self.ink, rgb('1f1529'), 0.65 - 0.27 * v), 'head', flip=s < 0, ao=0.58)

    def smile(self):
        m = self.mouth
        u = along(-1, 1, 65) if m.style == 'chomp' else sin(along(-pi / 2, pi / 2, 33))
        x = u * m.width
        a = np.maximum(0, 1 - u * u)
        curve = m.y + m.rise * u * u + m.tilt * u
        if m.style == 'muzzle':
            curve += 12 * np.exp(-((u / 0.29) ** 2))
        top = curve + 0.13 * m.opening * a
        gap = m.opening * a ** (0.58 if m.style in ('pout', 'crease', 'bill', 'chomp') else 0.78)
        base = top - gap
        edge = a**0.55
        rig = self.form.rig
        flat = self.part == 'rewind'
        inset = 0 if flat else min(8, 1.6 + m.opening * 0.17)
        outer = []
        for s, line in [(1, top), (-1, base)]:
            rolled = m.style in ('bill', 'pout')
            size = 0 if flat else (14 if rolled else 8)
            last = line + s * edge * size
            outer.append(last)
            if flat:
                continue
            skin = self.color(x, last)
            tint = mix(skin, rgb('ff6939' if rolled else 'b93334'), 0.39 if rolled else 0.12)
            mid = mix(tint, self.ink, 0.38)
            highlight = mix(tint, rgb('ffebae'), 0.18 if s < 0 else 0.04)
            v = np.array([0, 0.20, 0.38, 0.62, 0.85, 1])[:, None]
            z = np.array([-inset, -0.8, 2.2, 3.1, 1.15, 0])[:, None]
            if rolled:
                z[2:5] *= 2
            lip = self.surface(x, line + v * (last - line), edge * z)
            patch(
                lip,
                np.array([self.ink + skin * 0, mid, tint, highlight, skin, skin]),
                rig,
                flip=s < 0,
                ao=0.56,
            )

        def layer(start, stop, color, bulge=0):
            t = along(0, 1, 5)[:, None]
            f = start + (stop - start) * t
            q = self.surface(x, top - f * gap, edge * (-inset + bulge * sin(pi * t)))
            patch(q, color, rig, flip=True, ao=0.31)

        cavity = rgb('361327') if self.part not in ('mochi', 'duster') else rgb('170f25')
        if flat:
            layer(0, 1, '5cf5ff')
        elif m.style == 'chomp':
            # Interlock both rows on a curved jaw. Enamel and the dark
            # negative space between teeth meet on the same contour.
            saw = 1 - abs((u * 8) % 2 - 1)
            upper = 0.055 + 0.75 * saw**1.55
            lower = 0.95 - 0.40 * (1 - saw) ** 1.35
            enamel = mix(rgb('fffbe3'), rgb('ceb08a'), 0.42 * u * u)[None, :]
            layer(0, upper, enamel, 3.8 * saw)
            layer(upper, lower, cavity)
            layer(lower, 1, enamel, 2 * (1 - saw))
        elif m.style == 'buck':
            tip = 0.67 * ease(abs(u - 0.09), 0.29, 0.185)
            layer(0, tip, 'fff8df', 3 * tip)
            layer(tip, 1, cavity)
        elif m.style == 'teeth':
            until = 0.59 + 0.13 * a
            layer(0, 0.11, cavity)
            layer(0.11, until, mix(rgb('fff4dd'), rgb('cfa590'), 0.65 * u**4)[None, :], 2.8)
            layer(until, 1, cavity)
        elif m.style in ('tongue', 'fang'):
            h = 0.64 + 0.27 * u * u
            layer(0, h, cavity)
            layer(h, 1, mix(rgb('ff6c77'), rgb('98233f'), u * u)[None, :], 2.1)
        else:
            layer(0, 1, cavity)
        return x, outer[0], outer[1]

    def fill(self, h, t, holes):
        # Work in normalized lateral distance so even a nearly rectangular
        # head has evenly spaced samples across the nose. Keep the boundary
        # of the rear half exactly coincident with the original loft.
        form = self.form
        grid = power(sin(t), form.e)
        q, y = np.broadcast_arrays(grid, h)
        keep = np.ones_like(q, dtype=bool)
        low = min(np.min(bottom) for _, _, bottom in holes) - 28
        high = max(np.max(top) for _, top, _ in holes) + 35
        keep[(abs(q) < 0.98) & (y > low) & (y < high)] = False
        spacing = 8 if self.part in ('pizza', 'kernel') else 6
        rows = along(max(low, form.lo + 1), min(high, form.hi - 1), int((high - low) / spacing) + 1)
        count = int(np.max(form.section(rows)[0]) * 1.92 / spacing)
        grid2, y2 = np.meshgrid(along(-0.974, 0.974, count), rows)
        q = np.r_[q[keep], grid2.ravel()]
        y = np.r_[y[keep], y2.ravel()]

        # Remove interior samples and reserve the edge loops for the features.
        def project(x, y):
            width, _, _, center = form.section(y)
            assert np.all(abs(x - center) < width), f'{self.part} opening exceeds the face'
            return np.stack([(x - center) / width * 160, y], axis=-1)

        points = np.column_stack([q * 160, y])
        contours = []
        for x, top, bottom in holes:
            contour = project(np.r_[x, x[-2:0:-1]], np.r_[top, bottom[-2:0:-1]])
            contours.append(contour)
            points = points[~inside(points, contour)]
            # Leave enough room to recover every short rim edge with Delaunay.
            for a, b in zip(contour, np.roll(contour, -1, axis=0)):
                center = 0.5 * (a + b)
                points = points[((points - center) ** 2).sum(1) > max(10, 0.28 * ((a - b) ** 2).sum())]
        pts = np.vstack([points, *contours])
        tri = Delaunay(pts).simplices
        for contour in contours:
            tri = tri[~inside(pts[tri].mean(axis=1), contour)]
        # A missing rim edge would open a pinhole during a blink.
        edges = set(zip(tri.ravel(), tri[:, [1, 2, 0]].ravel()))
        start = len(points)
        for contour in contours:
            for i in range(len(contour)):
                a, b = start + i, start + (i + 1) % len(contour)
                assert ((a, b) in edges) != ((b, a) in edges), (self.part, a, b)
            start += len(contour)
        q, y = pts[:, 0] / 160, pts[:, 1]
        w, _, _, cx = form.section(y)
        x = cx + q * w
        p = self.surface(x, y)
        uv = vec(512 + 154 * np.arcsin(power(q, 1 / form.e)), 990 - 966 * (y - form.lo) / (form.hi - form.lo))
        add(p, tri, self.color(x, y), form.rig, uv, ao=0.73)


def inside(pts, contour):
    """Even-odd fill in the planar triangulation."""
    x, y = pts.T
    mask = np.zeros(len(pts), dtype=bool)
    for (u, v), (a, b) in zip(contour, np.roll(contour, -1, axis=0)):
        if v != b:
            mask ^= ((y > v) != (y > b)) & (x < u + (a - u) * (y - v) / (b - v))
    return mask
