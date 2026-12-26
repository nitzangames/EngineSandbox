"""Garment layers fitted to the upper-body and arm surfaces in jacket.py."""

import numpy as np
from jacket import ink, ivory, shell, torso, trim, web
from mesh import (
    along,
    cord,
    ease,
    mix,
    oval,
    patch,
    profile,
    rgb,
    rings,
    skin_uv,
    unit,
    vec,
)
from numpy import cos, pi, sin
from physique import fitted_cut
from portrait import skin_tone
from style import look, name

cream = rgb('fff4e2')
denim = rgb('2d5078')


def sleeve_cap(side, edge, cuff, rig, color, textured):
    # Round the shoulder in the bind pose. Interpolate the actual endpoint
    # weights so the seam cannot separate as the arm swings.
    v = along(0, 1, 9)[:, None]
    t = along(-pi / 2, 1.5 * pi, len(edge))
    if fitted_cut:
        # A shallower curve keeps the deltoid below the shoulder ridge.
        curve = vec(side * 8, 2 + 6 * sin(t), 6 * cos(t))
    elif look:
        curve = vec(side * 12, 1 + 8 * sin(t), 9 * cos(t))
    else:
        curve = vec(side * 17, 6 + 16 * sin(t), 12 * cos(t))
    q = mix(edge, cuff, v) + (4 * v * (1 - v))[..., None] * curve
    cap_weights = mix(torso(edge), rig(cuff), ease(v))
    uv = skin_uv if color is skin_tone or name == 'mira' else None
    if textured:
        uv = vec(1330 + (t + pi / 2) * 676 / (2 * pi), 20 + (60 + 135 * v) * 1.4)
    patch(q, color, cap_weights, uv, flip=side > 0, ao=0.65)


def arm(s, tube, rig, edges):
    # Stations run from the deltoid to the hand. Every layer follows
    # the bend and twist of the same two-bone arm.
    t = along(-pi / 2, 1.5 * pi, 33)
    forearm = None

    def layer(rows, color, wrinkle=0, plaid=False, cap=False):
        nonlocal forearm
        h, r = np.array(rows).T
        if len(h) > 6:
            h = np.unique(np.r_[h, along(h[0], h[-1], int((h[-1] - h[0]) / 14))])
            r = profile(rows, h)[0]
        h = h[:, None]
        p = tube(h, t, r[:, None], wrinkle * ease(h, -30, 110))
        if cap:
            sleeve_cap(s, edges[s], p[0], rig, color, plaid)
        uv = vec(1330 + (t + pi / 2) * 676 / (2 * pi), 20 + (h + 105) * 1.4) if plaid else None
        if color is skin_tone:
            uv = skin_uv
            # Stop before the wrist weights begin. The hand continues
            # directly from this ring on characters with rolled sleeves.
            p = p[h[:, 0] <= 498]
            forearm = p[-1]
        patch(p, color, rig, uv, flip=s > 0)

    if look:
        from wardrobe import sleeves

        sleeves(s, layer)
        return forearm
    if name == 'hana':
        # Dropped shoulders, gathered fleece and striped rib cuffs.
        layer(
            [
                (90, 87),
                (190, 89),
                (271, 85),
                (315, 88),
                (382, 87),
                (431, 83),
                (472, 71),
                (492, 61),
                (504, 59),
                (511, 41),
            ],
            shell,
            0.82,
            cap=True,
        )
        layer([(489, 61), (496, 63), (505, 49), (534, 45), (546, 41), (548, 29)], web)
        layer([(514, 49), (522, 48)], cream)
        layer([(529, 48), (536, 47)], trim)
        for a, col in [(159, cream), (180, trim)]:
            layer([(a, 94), (a + 12, 94)], col, 0.78)
        return

    if name == 'soren':
        layer(
            [(90, 85), (120, 82), (148, 79), (226, 74), (262, 67), (273, 52)],
            'ffffff',
            0.9,
            plaid=True,
            cap=True,
        )
        layer([(233, 69), (237, 78), (251, 81), (266, 78), (277, 72), (277, 42)], '772736', 0.55)
        layer([(243, 80), (252, 82)], 'd75c46', 0.55)
    if name == 'jules':
        layer(
            [
                (90, 87),
                (128, 85),
                (162, 87),
                (188, 89),
                (217, 92),
                (220, 90),
                (220.5, 52),
            ],
            cream,
            0.4,
            cap=True,
        )
        layer([(201, 92), (206, 93)], 'd3c4b6', 0.4)
        layer([(210, 94), (215, 94)], 'e8dfce', 0.4)

    # Uncovered deltoid, biceps, elbow and forearm. Match the fitted wrist.
    bare = [
        (90, 70),
        (115, 64),
        (163, 62),
        (207, 58),
        (256, 47),
        (297, 44),
        (319, 46),
        (356, 53),
        (402, 50),
        (456, 42),
        (496, 38),
        (527, 36),
        (552, 35),
        (568, 30),
    ]
    start = {'mira': 90, 'soren': 207, 'jules': 163}[name]
    layer([(h, r) for h, r in bare if h >= start], skin_tone, cap=name == 'mira')
    if name == 'mira':
        layer([(453, 42), (456, 50), (485, 49), (518, 44), (522, 36)], ink)
        layer([(470, 51), (486, 50)], trim if s == 1 else shell)
        layer([(494, 49), (502, 48)], cream)
        if s == -1:
            layer([(111, 62), (115, 69), (157, 67), (161, 61)], ink)
            layer([(142, 69), (152, 68)], trim)
    elif name == 'jules':
        if s == 1:
            layer(
                [(235, 53), (239, 58), (293, 55), (358, 61), (416, 56), (472, 49), (518, 43), (520, 31)], ink
            )
            layer([(246, 59), (260, 58)], shell)
            layer([(475, 49), (481, 49)], trim)
        else:
            layer([(470, 41), (474, 49), (511, 45), (517, 37)], ivory)
            layer([(482, 49), (500, 48)], trim)
    elif s == 1:
        layer([(478, 44), (483, 48), (508, 46), (513, 38)], '673e29')
        oval(tube(496.0, pi / 2, 49.0), [21, 21, 20], trim, rig, 16, 8)
        oval(tube(496.0, pi / 2, 54.0), [17, 17, 17], ink, rig, 16, 8)
    return forearm


def band(surface, bottom, top, color, lift=3):
    t = along(-pi, pi, 65)
    h = np.linspace(bottom, top, 5)[:, None]
    patch(surface(h, t, lift), color, torso)


def shoulder(surface, angle, summit, lift, samples=16):
    """Follow the trapezius up to its ridge. Front and back share that exact last row."""
    a = along(0, pi / 2, samples)[:, None]
    h = 1440 + (summit - 1440) * sin(a)
    # A constant angular width would bulge toward the arm as the strap
    # rounds the top. Interpolate lateral distance in millimetres instead.
    start = np.abs(surface(1440, angle, lift)[..., 0])
    end = np.abs(surface(summit, pi / 2, lift)[..., 0])
    width = np.abs(surface(h, pi / 2, lift)[..., 0])
    x = start + (end - start) * sin(a)
    t = np.arcsin(np.minimum(x / width, 1) ** (1 / 0.93))
    t[0] = angle
    t[-1] = pi / 2
    # The centre of a closed shirt must stay on the sagittal plane.
    t[:, angle == 0] = 0
    return surface(h, t, lift) + vec(0, lift * sin(a), 0)


def binding(path, normal):
    # A closed ribbed welt. Orient its flat face along the cloth even where
    # the armhole turns under the arm. The stripe runs around the whole loop.
    tangent = unit(np.roll(path, -1, axis=0) - np.roll(path, 1, axis=0))
    cross = unit(np.cross(tangent, normal))
    up = np.cross(cross, tangent)
    w = 10 if name == 'jules' else 7
    section = np.array(
        [
            (-0.6, -10),
            (-1, 1),
            (-0.91, 4),
            (-0.55, 5),
            (-0.34, 5.3),
            (0.34, 5.3),
            (0.55, 5),
            (0.91, 4),
            (1, 1),
            (0.6, -10),
        ]
    )
    x, y = section.T[:, :, None]
    q = path[:, None] + cross[:, None] * w * x + up[:, None] * y
    stripe = cream if name == 'jules' else trim
    colors = np.array([ink] * 4 + [stripe] * 2 + [ink] * 4)
    patch(np.vstack([q, q[:1]]), colors, torso, ao=0.6)


def shirt(surface, heights):
    # Cut the sleeve opening from armpit to ridge. The two halves of the
    # torso supply a full 32-sided seam for each arm. Only singlets need
    # the torso beneath them, truncated a little below the opening.
    edges = {}
    under = name in ('jules', 'mira')
    inset = -4 if under else 0
    color = {'jules': cream, 'mira': skin_tone}.get(name, 'ffffff')
    u = along(0, 1, 17)
    meridian = along(-pi / 2, pi / 8, 11)[:, None]
    y = 1290 + 150 * (1 + sin(meridian)) / (1 + sin(pi / 8))
    t = (pi / 2 - 0.87 * cos(meridian)) * u
    lower = along(1210, 1290, 6)[:-1, None] if under else heights[heights < 1290, None]
    v = np.vstack([lower, y, along(1453, 1518, 6)[:, None]])
    angles = np.vstack([np.tile(pi / 2 * u, (len(lower), 1)), t, np.tile(t[-1], (6, 1))])
    for side in (-1, 1):
        halves = []
        for center, sign in ((0, side), (pi, -side)):

            def fitted(h, a, d, center=center, sign=sign):
                return surface(h, center + sign * a, d)

            crown = shoulder(fitted, t[-1], 1518 - 22 * u**2, inset, 7)
            body = np.concatenate([fitted(y, t, inset), crown[1:]])
            points = np.concatenate([fitted(lower, pi / 2 * u, inset), body])
            uv = skin_uv if name == 'mira' else None
            if not under:
                uv = vec(336 + (center + sign * angles) * 640 / pi, 16 + 1.46 * (1520 - v))
            patch(points, color, torso, uv, flip=sign < 0, ao=0.68 if under else 1)
            halves.append(body[:, -1])
        edges[side] = np.vstack([halves[0], halves[1][-2::-1]])
    return edges


def singlet(surface, heights):
    jersey = name == 'jules'
    u = along(0, 1, 16)
    pit = 1250
    h = np.r_[heights[heights < pit], along(pit, 1360, 9), along(1365, 1420, 12), along(1424, 1440, 5)][
        :, None
    ]
    arm_start = np.searchsorted(h[:, 0], pit)

    def loop(*panels):
        for left, right in zip(panels, panels[1:] + panels[:1]):
            assert np.linalg.norm(left[0][-1] - right[0][0]) < 0.001
        binding(*(np.concatenate([p[i][:-1] for p in panels]) for i in (0, 1)))

    def returning(part):
        return tuple(a[::-1] for a in part)

    neck = {}
    for side in (-1, 1):
        arm = []
        for front in (True, False):
            center = 0 if front else pi
            sign = side if front else -side
            # A V front for Jules, scoop for Mira. Keep the first row of
            # each opening at the centre line so its binding closes exactly.
            start = (1400 if jersey else 1370) if front else 1424
            split = np.searchsorted(h[:, 0], start)
            r = np.clip((h - h[split]) / (1440 - h[split]), 0, 1)
            inner = (0.33 if jersey else 0.4) * (
                r * (1.5 - 0.5 * r) if front and jersey else np.sqrt(r * (2 - r))
            )
            if not front:
                inner *= 0.86
            outer = 0.67 if jersey else 0.68 if front else 0.54
            drop = np.sqrt(np.clip((h - pit) / (1440 - pit), 0, 1))
            edge = pi / 2 - (pi / 2 - outer) * (1 - (1 - drop) ** 2) + 0.025 * ease(h, 1380, 1440)
            if front and not jersey:
                # Carry the singlet farther around the side of the chest.
                edge += 0.096 * ease(h, pit, 1305) * ease(h, 1440, 1365)
            angle = inner + (edge - inner) * u
            a = center + sign * angle
            lift = 4.5 if jersey else 3.0
            panel = surface(h, a, lift * ease(h, 1130, pit))
            summit = (1512 if jersey else 1509) - (18 if jersey else 13) * u
            crown = shoulder(
                lambda y, t, d, center=center, sign=sign: surface(y, center + sign * t, d),
                angle[-1],
                summit,
                lift,
            )
            q = np.concatenate([panel, crown[1:]])
            # UV seams at the shoulder crest and underarm share positions, normals and weights.
            height = np.r_[h[:, 0], along(1440, 1520, len(crown))[1:]][:, None]
            uv = vec(
                336
                + center * 640 / pi
                + sign * 640 / pi * np.vstack([angle, np.tile(angle[-1], (len(crown) - 1, 1))]),
                16 + 1.46 * (1520 - height),
            )
            patch(q, 'ffffff', torso, uv, flip=sign < 0, ao=0.75)
            normal = sign * unit(np.cross(np.gradient(q, axis=1), np.gradient(q, axis=0)))
            neck[side, front] = (q[split:, 0], normal[split:, 0])
            arm.append((q[arm_start:, -1], normal[arm_start:, -1]))

        loop(arm[0], returning(arm[1]))
    loop(neck[1, True], returning(neck[1, False]), neck[-1, False], returning(neck[-1, True]))


def bib(surface):
    # Raised, stitched denim bib wrapping the waist, two rear crossing braces.
    brass = rgb('efb962')
    band(surface, 966, 1015, ink)
    band(surface, 976, 1009, denim, 5)
    band(surface, 1002, 1006, brass, 6)
    u = along(-1, 1, 15)
    v = along(0, 1, 16)[:, None]
    q = surface(987 + 351 * v, u * (0.53 + 0.91 * (1 - v) ** 3), 5)
    patch(q, denim, torso)
    cord(q[-1], 4, web, torso)
    for x in [-1, 1]:
        # One continuous strap including both tapers and the crossover.
        pieces = []
        b = along(-1, 1, 9)
        for back in (False, True):
            k = along(0, 1, 26 if back else 10)[:, None]
            h = 995 + 445 * k if back else 1310 + 130 * k
            a = -0.75 + 1.39 * k if back else 0.515 + 0.125 * k
            a = a + 0.13 * b
            lift = 6 + 3 * (1 - b**4)
            offset = 8 * ease(k, 0.3, 0.48) * ease(k, 0.8, 0.6) if back and x > 0 else 0

            def fitted(y, t, d, back=back, x=x):
                return surface(y, x * (pi - t if back else t), d)

            crest = shoulder(fitted, a[-1], 1497 - 8 * b, lift)
            pieces.append(np.concatenate([fitted(h, a, lift + offset), crest[1:]]))
        assert np.allclose(pieces[0][-1], pieces[1][-1])
        strap = np.vstack([pieces[0], pieces[1][-2::-1]])
        patch(strap, mix(denim, web, b**6), torso, flip=x < 0)
        for edge in [1, -2]:
            cord(strap[:, edge], 1.5, 'f6c77f', torso, n=5, ref_axis=(1, 0, 0))
        at = surface(1329, x * 0.51, 16)
        oval(at, [17, 17, 12], ink, torso)
        oval(at + [0, 0, 6], [13, 13, 11], brass, torso, uv=[1960, 2000])
        # Folded shirt collar points.
        p = surface(
            1415 + 87 * v + 36 * abs(u) * (1 - v),
            x * (0.29 + 0.05 * v + u * (0.01 + 0.31 * v)),
            14 - 4 * v + 7 * sin(pi * v),
        )
        if x < 0:
            p = p[:, ::-1]
        patch(p, '8a2631', torso)
        cord(p[:, 0 if x > 0 else -1], 2.3, 'e96e50', torso, n=5)
    rings(
        [
            (1479, 102, 95, -17),
            (1517, 89, 88, -17),
            (1529, 83, 81, -17),
            (1531, 77, 76, -17),
            (1526, 64, 62, -17),
        ],
        torso,
        '742434',
    )
    # A deep pencil pocket with a leather label.
    pouch = surface(1105 + 168 * v + 22 * abs(u) * (1 - v), u * 0.39, 10 + 5 * sin(pi * v))
    patch(pouch, '406389', torso)
    for edge in (pouch[:, 1], pouch[:, -2], pouch[1], pouch[-2]):
        cord(edge, 1.8, brass, torso, n=5)
    patch(surface(np.array([[1213], [1252]]), u * 0.148, 19), 'be7542', torso)
    for y in (1380, 1432):
        oval(surface(y, 0, 4), [8, 8, 5], ivory, torso)
    for i in (-1, 1):
        patch(surface(968 + 56 * v[::3], i * 0.76 + 0.055 * u, 9), denim, torso)


def hoodie(surface):
    band(surface, 914, 989, '2c1f44', 1.5)
    band(surface, 989, 1010, cream, 3)
    band(surface, 1010, 1054, web, 5)
    band(surface, 1021, 1032, trim, 6)
    # Thick hood, with the lining visible where it folds down at the back.
    t = along(-pi, pi, 49)
    y, w, d, z = np.array(
        [
            (1258, 20, 13, -144),
            (1288, 84, 33, -145),
            (1367, 140, 52, -143),
            (1452, 155, 65, -131),
            (1507, 125, 60, -110),
            (1523, 108, 46, -96),
            (1513, 90, 39, -96),
            (1472, 63, 32, -112),
            (1412, 10, 4, -142),
        ]
    ).T[:, :, None]
    hood = vec(w * 0.84 * sin(t), y + 18 * cos(t), z + 19 + d * cos(t))
    patch(hood[:6], shell, torso)
    patch(hood[5:], web, torso)
    cord(hood[5], 6, 'f3b6df', torso, ref_axis=(0, 1, 0))
    cord(hood[:6, 0], 3, web, torso, n=6)
    rings(
        [
            (1441, 99, 90, -18),
            (1479, 102, 99, -16),
            (1499, 99, 97, -16),
            (1515, 87, 84, -17),
            (1518, 72, 78, -17),
            (1515, 42, 45, -17),
            (1503, 40, 42, -17),
        ],
        torso,
        'c5a0f7',
    )
    for side in [-1, 1]:
        stop = 1302 + 24 * side
        y = along(1458, stop, 23)
        line = surface(y, side * (0.225 + 0.026 * sin(y * 0.04)), 12)
        cord(line, 4.4, cream, torso)
        oval(line[0], [10, 10, 6], ink, torso)
        oval(line[-1], [6, 12, 6], trim, torso)
    u = along(-1, 1, 17)
    v = along(0, 1, 10)[:, None]
    pocket = surface(1055 + 122 * v, u * (0.8 - 0.34 * v), 6 + 6 * sin(v * pi))
    patch(pocket, '9064c8', torso)
    for edge in [0, -1]:
        cord(pocket[:, edge], 6, 'd9b3fa', torso)
    # Woven crossbody strap and a curved padded bag on the lower back.
    halves = []
    b = along(-1, 1, 9)
    for back in (False, True):
        k = along(0, 1, 27)[:, None]
        h = 1040 + 400 * k
        a = np.interp(k, [0, 0.24, 0.76, 1], [-pi / 2, -0.84, 0.34, 0.68]) + b * 0.112
        lift = 4 + 1.6 * (1 - b**4)
        # Clear the kangaroo pocket and pass beneath the hood.
        depth = 0 if back else 11 * ease(h, 1040, 1090) * ease(h, 1260, 1180)

        def sling(y, t, d, back=back):
            return surface(y, pi - t if back else t, d)

        crest = shoulder(sling, a[-1], 1492 - 6 * b, lift)
        halves.append(np.concatenate([sling(h, a, lift + depth), crest[1:]]))
    strap = np.vstack([halves[0], halves[1][-2::-1]])
    patch(strap, ink, torso)
    for edge in [0, -1]:
        wall = (
            strap[:, edge]
            - unit(vec(strap[:, edge, 0], np.maximum(0, strap[:, edge, 1] - 1410), strap[:, edge, 2])) * 10
        )
        patch(np.stack([wall, strap[:, edge]], axis=1), ink, torso, flip=edge == -1)
    for edge in [1, -2]:
        cord(strap[:, edge], 1.4, trim, torso, n=5, ref_axis=(1, 0, 0))
    # Buckle frame and keeper above the chest graphic.
    for row in (21, 23):
        cord(strap[row], 4, 'ffe8cb', torso, n=6)
    for edge in (0, -1):
        cord(strap[21:24, edge], 4, 'ffe8cb', torso, n=6)

    # Close the bellows of the sling on all four edges, including the
    # narrow section seen in profile. Keep every panel on the torso rig.
    def pouch(offset, width, height):
        h = 1146 + 67 * height * (v * 2 - 1) + 22 * u
        a = pi + width * u * (0.76 - 0.12 * (2 * v - 1) ** 6)
        return surface(h, a, offset + 6 * sin(pi * v))

    prev = pouch(-6, 0.95, 0.88)
    for offset, color, width, height in [
        (16, ink, 1, 1),
        (29, 'd54e70', 1, 1),
        (35, trim, 0.95, 0.95),
        (35, 'e5547c', 0.82, 0.63),
        (48, 'ff979a', 0.78, 0.59),
    ]:
        q = pouch(offset, width, height)
        for a, b in ((prev, q), (prev.transpose(1, 0, 2), q.transpose(1, 0, 2))):
            for edge in [0, -1]:
                patch(np.array([a[edge], b[edge]]), color, torso, flip=(edge == 0) != (a is prev))
        if offset == 35 and width == 0.95:
            patch(q, color, torso)
        prev = q
    patch(prev, 'ff979a', torso)
    cord(surface(1172 + 22 * u, pi + 0.58 * u, 55), 4, ink, torso)
    oval(surface(1176, pi + 0.36, 57), [8, 17, 7], cream, torso)


def details(surface):
    if name == 'soren':
        bib(surface)
    elif name == 'hana':
        hoodie(surface)
    elif name == 'jules':
        rings(
            [
                (1480, 87, 87, -16),
                (1506, 83, 81, -17),
                (1518, 74, 72, -16),
                (1521, 63, 60, -16),
                (1518, 48, 44, -16),
                (1504, 43, 41, -16),
            ],
            torso,
            ink,
        )
        band(surface, 916, 930, ink)
    else:
        band(surface, 918, 1004, ink)
        band(surface, 993, 1003, trim, 4)
        # Neck chain lies on exposed skin inside the scoop neckline.
        u = along(-1, 1, 31)
        chain = surface(1418 + 87 * abs(u) ** 1.45, u * (0.36 + 0.27 * u * u), 0)
        chain[1:-1] = (chain[2:] + 2 * chain[1:-1] + chain[:-2]) / 4
        a = along(0, pi, 17)
        back = vec(55 * cos(a), 1519 + 2 * sin(a), -16 - 58 * sin(a))
        loop = np.vstack([[-58, 1513, 14], chain, [58, 1513, 14], back, [-58, 1513, 14]])
        cord(loop, 2.3, trim, torso, n=6)
        oval(chain[15] + [0, -7, 4], [9, 12, 4], trim, torso)
