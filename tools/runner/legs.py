"""Keep the stitched inseam, contact shoes and finger rig from the fitted walker."""

import legwear
import numpy as np
from jacket import ink, ivory, shell, torso, trim, web, zipper
from mesh import (
    add,
    along,
    cord,
    ease,
    mix,
    parts,
    patch,
    pieces,
    pos,
    power,
    profile,
    rgb,
    rings,
    skin,
    skin_uv,
    transfer,
    tri,
    vec,
    weights,
)
from numpy import cos, pi, sin
from physique import fit_trousers
from portrait import skin_tone
from style import face, kit, look, mascot, original
from style import name as runner

fitted_weights = transfer(1)
slate = rgb(kit.fold)
fabric = rgb(kit.pants)


def waistband(p, w):
    # The fitted source lets the thighs pull the waist down in a squat.
    # Blend across the seat into the jacket's hip weights under its hem.
    return mix(w, torso(p), ease(p[:, 1], 771, 937))


def pants_rig(p):
    return waistband(p, fitted_weights(p))


def source(part):
    ids = np.flatnonzero(parts == part)
    f = tri[(parts[tri] == part).all(1)]
    return pos[ids], np.searchsorted(ids, f), skin[ids]


def hand(s):
    p, f, w = source(7 if s > 0 else 6)
    # Darker backs, warm fingertips. Retain the original palm and finger pads.
    _x, y, _z = p.T
    shade = mix(skin_tone, rgb('ad583c' if original else face.shadow), ease(y, 1000, 934) * 0.55)
    if mascot or runner in ('vega', 'bram', 'lux', 'zuri', 'ash', 'tess'):
        shade = mix(ink, web, ease(y, 905, 980))
        add(p, f, shade, w)
    else:
        add(p, f, shade, w, uv=skin_uv)


def trousers():
    first = len(pieces)
    p, f, w = source(1)
    # Split long triangles to support folds around the knee and lower leg.
    edges, idx = np.unique(
        np.sort(f[:, [[0, 1], [1, 2], [2, 0]]], axis=2).reshape(-1, 2), axis=0, return_inverse=True
    )
    a, b, c = f.T
    d, e, g = (idx.reshape(-1, 3) + len(p)).T
    f = np.vstack([vec(a, d, g), vec(b, e, d), vec(c, g, e), vec(d, e, g)])
    p, w = [np.vstack([v, v[edges].mean(1)]) for v in (p, w)]
    x, y, z = p.T
    h = np.interp(y, [35, 70, 103, 140, 193, 290, 405, 1000], [159, 187, 201, 222, 260, 330, 405, 1000])
    step = ease(h, 701, 523)
    s = np.sign(x)
    cx = np.interp(h, [166, 332, 480, 690], [101, 94, 92, 92])
    cz = np.interp(h, [160, 300, 480, 650], [-9, -10, 3, 6])
    t = np.arctan2(abs(x) - cx, z - cz)
    roll = (
        0.44 * sin(0.136 * h + 1.9 * sin(t * 2))
        + 0.43 * sin(0.104 * h - 3 * cos(t) + 1.2)
        + 0.23 * sin(0.055 * h + 4 * sin(t))
    )
    fold = ease(h, 687, 530) * (2.8 + 3 * ease(h, 390, 486) + 4 * ease(h, 315, 240))
    r = np.interp(
        h,
        [159, 174, 184, 194, 217, 258, 315, 382, 419, 457, 510, 560, 643, 711],
        [46, 56, 59, 56, 68, 64, 66, 71, 67, 75, 75, 74, 83, 91],
    )
    color = mix(fabric, slate, 0.46 + 0.26 * roll * step)
    if original:
        color = mix(color, ink, ease(h, 280, 242))
        radius = r + roll * fold
    else:
        radius, color = legwear.cut(h, t, r, roll * fold, color)
    qx = x * (1 - step) + s * (cx + sin(t) * radius) * step
    qz = z * (1 - step) + (cz + cos(t) * radius * 1.03) * step
    p = vec(qx, h, qz)
    for side in [-1, 1]:
        w = mix(w, weights('calf_L' if side > 0 else 'calf_R'), (s == side) * ease(h, 312, 220))
    add(p, f, color, waistband(p, w))
    for side in [-1, 1]:
        name = 'calf_L' if side > 0 else 'calf_R'
        if not original:
            legwear.layers(side, name, pants_rig, p)
            continue
        rings(
            [
                (135, 41, 46, -9, side * 100),
                (138, 48, 49, -9, side * 100),
                (171, 55, 55, -9, side * 100),
                (199, 47, 48, -9, side * 100),
            ],
            name,
            ink,
            24,
        )
        rings([(142, 49, 51, -9, side * 100), (149, 51, 53, -9, side * 100)], name, web, 24)

        # Sewn cargo pockets and two rear welts. Sample the same weight
        # field for all their layers, even when folded into a crouch.
        def bag(center, down, wide, depth, span, rise, col):
            t = along(-pi, pi, 21)
            v = np.array([[-1, 0.001], [-0.97, 0.87], [-0.87, 1], [0.81, 1], [0.96, 0.94], [1, 0.001]])
            h = v[:, 0, None]
            z = v[:, 1, None] * power(cos(t), 0.47)
            x = v[:, 1, None] * power(sin(t), 0.47)
            front = np.cross(wide, down)
            q = (
                center
                + (h * rise)[..., None] * down
                + (x * span)[..., None] * wide
                + (z * depth - x * x * np.minimum(span * 0.32, 20))[..., None] * front
            )
            patch(q, col, pants_rig)

        up = np.array([0, 1, 0])
        wide = np.array([-0.23, 0, -side * 0.973])
        out = np.cross(wide, up)
        center = np.array([173 * side, 701, -23])
        bag(center, up, wide, 24, 68, 95, ink)
        bag(center + 9 * out, up, wide, 23, 65, 86, slate)
        bag(center + out * 19 + up * 54, up, wide, 22, 69, 30, web)
        bag(center + out * 26 + up * 29, up, wide, 16, 67, 6, zipper)
        bag(center + out * 34 + up * 29, up, wide, 12, 13, 20, trim if side == 1 else ink)
        # Reflective welt on the outside of the thigh.
        v = along(0, 1, 13)
        cord(vec(side * (159 + 9 * v), 804 + 84 * v, 50 - 30 * v), 6, ink, pants_rig)
        wide = np.array([-0.93, 0, -0.37 * side])
        center = np.array([88 * side, 853, -118])
        bag(center, up, wide, 23, 67, 30, ink)
        bag(center + np.cross(wide, up) * 12 + up * 4, up, wide, 14, 67, 20, slate)
        if side == 1:
            bag(center + np.cross(wide, up) * 23 + up * 8, up, wide, 6, 19, 8, shell)

    for positions, *_ in pieces[first:]:
        fit_trousers(positions)


def sneaker(s):
    p, f, w = source(4 if s > 0 else 5)
    x, y, z = p.T
    bone = 'foot_L' if s == 1 else 'foot_R'
    calf = weights('calf_L' if s > 0 else 'calf_R')
    # Preserve the original floor contact patch and its ankle / toe blending.
    base = p.copy()
    base[:, 1] = np.where(y < 12, y, 12 + 0.09 * (y - 12))
    base[:, 0] = x - np.sign(x - s * (101 + 0.11 * z)) * np.minimum(4, np.maximum(0, y - 12))
    add(base, f, '202337', w)
    foot = transfer(4 if s > 0 else 5)
    # Loft the upper and contrast midsole as continuous cross sections,
    # with all the stitched panels evaluating the same skin field.
    shape = [
        (-98, 91, 2, 38, 4),
        (-95, 91, 20, 62, 3),
        (-85, 92, 36, 81, 3),
        (-69, 94, 44, 93, 3),
        (-45, 96, 46, 99, 3),
        (-5, 99, 47, 104, 3),
        (26, 101, 47, 107, 3),
        (48, 105, 48, 99, 3),
        (97, 114, 54, 81, 3),
        (126, 119, 55, 67, 3),
        (157, 122, 52, 60, 4),
        (179, 124, 42, 53, 7),
        (196, 125, 31, 44, 12),
        (210, 125, 17, 35, 15),
        (216, 124, 1, 29, 18),
    ]
    z = np.unique(np.r_[np.array(shape)[:, 0], along(-96, 213, 28)])[:, None]

    def panel(zz, u, v, color, off=0):
        cx, width, h, b = profile(shape, zz)
        p = vec(s * (cx + u * (width + off)), b + (h - b) * v, zz)
        patch(p, color, foot, flip=s < 0)

    # Contact geometry is shared, but each upper has its own cut and materials.
    if mascot or look:
        boots = (mascot or look).legs in ('work', 'field', 'riding', 'guard', 'moto')
        sole, quarter, cap, lace, counter = (
            (ink, web, ink, trim, web) if boots else (ivory, shell, trim, ivory, ink)
        )
    else:
        sole, quarter, cap, lace, counter = {
            'breakwater': (ivory, web, shell, ivory, ink),
            'mira': (legwear.cream, shell, rgb('38d8be'), trim, shell),
            'soren': (rgb('503229'), legwear.tan, rgb('703717'), rgb('ecc187'), rgb('653322')),
            'hana': (legwear.cream, rgb('e67492'), legwear.cream, rgb('ffbed5'), rgb('724292')),
            'jules': (legwear.cream, ink, trim, legwear.cream, ink),
        }[runner]
    # Counter, collar, tongue and toe sweep.
    for k in [-1, 1]:
        # Run from ground to top along the outer flank.
        foot_h = profile(shape, z)[2]
        seam = np.minimum(0.55, 24 / foot_h) + 0.05 * sin(z * 0.031)

        def stripe(a, b, rx, ry, col, k=k):
            if k < 0:
                a, b, rx, ry = b, a, ry, rx
            panel(z, k * np.array([rx, ry]), np.broadcast_to(np.c_[a + 0 * z, b + 0 * z], (len(z), 2)), col)

        stripe(0, 0.063, 0, 0.96, zipper)
        stripe(0.063, 0.096, 0.96, 0.98, sole)
        stripe(0.096, seam - 0.026, 0.98, 1, sole)
        stripe(seam - 0.026, seam, 1, 0.98, rgb('ddd2bc'))
        stripe(seam, seam + 0.054, 0.98, 0.95, ink)
        toe = ease(z, 137, 166)
        color = mix(mix(quarter, ivory, ease(z, -2, 42)), cap, toe) if original else mix(quarter, cap, toe)
        stripe(seam + 0.054, 0.714, 0.95, 0.84, color)
        stripe(0.714, 0.858, 0.84, 0.702, mix(counter, cap, toe))
        stripe(0.858, 0.946, 0.702, 0.50, mix(counter, ivory if original else cap, ease(z, 129, 157)))
        stripe(0.946, 0.993, 0.50, 0.26, mix(counter, ivory if original else cap, ease(z, 129, 157)))
        stripe(0.993, 1, 0.26, 0, mix(counter, ivory if original else cap, ease(z, 129, 157)))

    # Sock with woven rings, and a padded heel.
    def ankle(p):
        return mix(weights(bone), calf, ease(p[:, 1], 50, 134))

    rings(
        [
            (50, 34, 46, -10, s * 99),
            (92, 38, 43, -10, s * 99),
            (128, 38, 45, -9, s * 99),
            (185, 39, 44, -7, s * 100),
        ],
        ankle,
        ivory,
        24,
    )
    for h in [113, 124]:
        rings([(h, 39, 46, -10, 99 * s), (h + 5, 39, 46, -10, 99 * s)], ankle, ink, 24)
    rings(
        [
            (67, 44, 67, -16, s * 98),
            (92, 46, 69, -15, s * 98),
            (102, 45, 67, -16, s * 98),
            (108, 42, 61, -17, s * 98),
            (103, 35, 42, -15, s * 98),
        ],
        foot,
        counter,
        28,
    )
    rings([(76, 47, 71, -15, s * 98), (88, 47, 71, -15, s * 98)], foot, shell if original else quarter, 28)
    cord(
        [[s * 91, 33, -96], [s * 92, 68, -91], [s * 93, 98, -86], [s * 94, 116, -80], [s * 95, 96, -68]],
        [11, 11, 10, 10, 10],
        shell if original else cap,
        foot,
        8,
        9,
        flat=0.37,
    )
    for j in range(6):
        u = along(-1, 1, 9)
        zz = 49 + j * 15 + u * (3 if j % 2 else -3)
        cx, width, height, b = profile(shape, zz)
        cord(
            vec(s * cx + u * width * 0.74, height + 3 - 12 * u * u, zz),
            [2, 3, 3.5, 3.6, 3.6, 3.6, 3.5, 3, 2],
            lace,
            foot,
        )
    if runner in ('soren', 'hana') or (look and boots):
        return
    for k in [-1, 1]:
        # Inlaid golden chevrons on the quarter.
        t = along(0, 1, 11)[:, None]
        zz = 85 - 58 * t + np.array([0, 17])
        cx, width, h, b = profile(shape, zz)
        x = s * (cx + k * (width * (0.962 - 0.096 * t) + 1))
        y = b + (h - b) * (0.395 + 0.3 * t)
        patch(vec(x, y, zz), trim, foot, flip=k * s > 0)
