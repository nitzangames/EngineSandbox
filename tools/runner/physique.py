"""Bind-space proportions. The skeleton, grip, face and shoe contacts stay fixed."""

from typing import NamedTuple

import numpy as np
from mesh import ease, profile
from style import female, look, mascot, name


class Build(NamedTuple):
    # X and Z scale at the seat, waist, ribs, chest and shoulders.
    seat: tuple
    waist: tuple
    ribs: tuple
    chest: tuple
    shoulders: tuple
    projection: float  # garment projection at the bust, millimetres
    neck: float
    shoulder_x: float  # lateral offset of each sleeve, millimetres
    arm: tuple  # deltoid, upper arm, elbow and forearm radii
    leg: tuple  # calf, knee and thigh radii


builds = {
    'breakwater': Build((1, 1), (1, 1), (1, 1), (1, 1), (1, 1), 0, 1, 0, (1, 1, 1, 1), (1, 1, 1)),
    'mira': Build(
        (1.098, 1.089),
        (1.0, 1.0),
        (1.0, 1.0),
        (1.0, 1.0),
        (1.0, 1.0),
        85,
        0.81,
        -29,
        (0.80, 0.76, 0.74, 0.78),
        (0.95, 0.81, 1.12),
    ),
    'soren': Build(
        (1.07, 1.09),
        (1.18, 1.25),
        (1.17, 1.21),
        (1.14, 1.16),
        (1.10, 1.08),
        0,
        1.16,
        21,
        (1.16, 1.19, 1.08, 1.14),
        (1.11, 1.05, 1.12),
    ),
    'hana': Build(
        (0.995, 0.977),
        (0.925, 0.91),
        (0.90, 0.90),
        (0.88, 0.88),
        (0.89, 0.91),
        74,
        0.73,
        -43,
        (0.65, 0.64, 0.67, 0.72),
        (0.85, 0.75, 0.88),
    ),
    'jules': Build(
        (0.94, 0.93),
        (0.84, 0.84),
        (0.92, 0.86),
        (0.98, 0.91),
        (1.02, 0.98),
        0,
        0.89,
        4,
        (0.98, 0.88, 0.80, 0.81),
        (0.86, 0.80, 0.87),
    ),
}


def proportions(frame):
    hip, waist, ribs, shoulder, projection, arm, thigh, calf = frame
    # Blend toward the common wrist and knee as the shoulder moves in or out.
    offset = -31 + 96 * (shoulder - 1) if female else 156 * (shoulder - 1)
    return Build(
        (hip, 0.37 + 0.63 * hip),
        (waist, 1 + 1.05 * (waist - 1)),
        (ribs, ribs),
        (0.75 * ribs + 0.25 * shoulder, ribs),
        (shoulder, 0.3 + 0.7 * shoulder),
        projection,
        0.82 * shoulder if female else 0.5 * (arm + shoulder),
        offset,
        (arm, arm, 0.7 * arm + 0.26, 0.75 * arm + 0.25),
        (calf, calf * (0.85 if female else 0.96), thigh),
    )


if mascot:
    hip, shoulder, arm, thigh, calf = mascot.frame
    build = proportions((hip, 1, 1, shoulder, 0, arm, thigh, calf))
else:
    build = proportions(look.frame) if look else builds[name]
fitted_cut = female
close_fit = name in ('mira', 'vega', 'inez', 'lux', 'pippa', 'zuri')


def trunk_scales(h):
    return profile(
        [
            (914, *build.seat),
            (1148, *build.waist),
            (1250, *build.ribs),
            (1340, *build.chest),
            (1430, *build.shoulders),
            (1514, 1, 1),
        ],
        np.clip(h, 914, 1514),
    )


# Fitted torso sections, in mm. Width and depth are radii. The centre
# moves forward at the lumbar curve, then back again below the scapulae.
fitted_sections = [
    (914, 186, 132, -17),
    (954, 176, 126, -13),
    (1004, 157, 117, -9),
    (1050, 141, 106, -5),
    (1115, 128, 94, 0),
    (1155, 130, 95, 1),
    (1210, 141, 102, 0),
    (1250, 150, 108, -3),
    (1290, 161, 115, -6),
    (1328, 170, 119, -8),
    (1375, 174, 119, -10),
    (1417, 175, 107, -14),
    (1450, 170, 94, -18),
    (1475, 155, 87, -22),
    (1496, 124, 77, -24),
    (1509, 82, 65, -24),
    (1518, 28, 47, -20),
]


def front_drape(h, t):
    # Cross sections through the garment. Follow the upper chest into
    # a rounded lower contour, then return to the ribcage under the bust.
    singlet = close_fit
    lateral = np.sin(t)
    forward = np.maximum(np.cos(t), 0)
    centre = np.exp(-((lateral / 0.25) ** 2))
    rise = h - (1314 if singlet else 1306) - 12 * lateral**2 - (12 if singlet else 6) * centre
    if not singlet:
        # The fleece hangs farther down before it meets the waist.
        rise = np.where(rise < 0, rise * 0.79, rise * 0.95)
    fullness = profile(
        [
            (-104, 0),
            (-75, 0.16),
            (-53, 0.55),
            (-26, 0.89),
            (0, 1),
            (31, 0.92),
            (65, 0.64),
            (105, 0.28),
            (138, 0.06),
            (164, 0),
        ],
        np.clip(rise, -104, 164),
    )[0]
    # Round each side independently. The taut fabric spans the middle
    # and loses depth toward the armholes, before the sleeve seam.
    span = 0.38 if singlet else 0.408
    arch = np.exp(-(((lateral**2 - 0.18) / span) ** 2)) * forward**0.75
    arch -= (0.084 if singlet else 0.056) * centre * forward
    drape = build.projection * fullness * arch
    if singlet:
        # A shallow plane below the necklace fades out at the armpit.
        bone = h - 1460 - 23 * np.abs(lateral)
        drape += (3 * np.exp(-((bone / 11) ** 2)) - 3 * np.exp(-(((bone - 16) / 15) ** 2))) * forward**3
    return drape


def arm_scale(h):
    shoulder, bicep, elbow, forearm = build.arm
    return profile(
        [
            (-88, 1),
            (24, shoulder),
            (151, bicep),
            (298, elbow),
            (367, forearm),
            (450, forearm),
            (481, max(0.84, forearm)),
            (505, 1),
        ],
        np.clip(h, -88, 505),
    )[0]


def fit_trousers(p):
    # Use the same field on the trousers, welts and pocket flaps after
    # sampling their weights. Scale below the seat around each leg. Keep
    # the inside thigh seam continuous and blend into the jacket hem.
    x, y, z = p.T
    calf, knee, thigh = build.leg
    leg = [(190, 1), (335, calf), (490, knee), (660, thigh), (747, thigh)]
    radius = profile(leg, np.clip(y, 190, 747))[0]
    seat = ease(y, 680, 885)
    cx = np.interp(y, [166, 332, 480], [101, 94, 92])
    cz = np.interp(y, [160, 300, 480, 650, 870], [-9, -10, 3, 6, -15])
    local = x - np.sign(x) * cx
    # Grow outwards at the knee. Slimmer legs can narrow on both sides
    # below the inseam, where the two trouser legs are separate.
    inside = ease(abs(x), 78, 0)
    free = 1 - inside * np.where(radius < 1, ease(y, 540, 694), 1)
    x += local * (radius - 1) * free * (1 - seat) + x * (build.seat[0] - 1) * seat
    z += (z - cz) * ((radius - 1) * (1 - seat) + (build.seat[1] - 1) * seat)
    if fitted_cut:
        # Give the outer thigh a continuous arc up to the widest part of
        # the hip. Keep the inseam, the waistband overlap and the boots fixed.
        crest = np.exp(-(((y - 828) / 103) ** 2))
        x += np.sign(x) * ease(abs(x), 85, 180) * crest * (6 if name == 'mira' else 8)
        z -= (16 if name == 'mira' else 14) * crest * ease(z, -22, -110)
        # Taper the thigh into the knee, retaining front-to-back muscle depth.
        x -= np.sign(x) * ease(abs(x), 85, 167) * np.exp(-(((y - 608) / 101) ** 2)) * 7
        z -= 7 * np.exp(-(((y - 353) / 74) ** 2)) * ease(z, 15, -35)
        # Match the waistband to the inside of the flared hem. The rear of
        # the top sits higher than the front, so carry the slope around it.
        hem, width, depth, centre = fitted_sections[0]
        a = x / (width * build.seat[0])
        b = (z - centre) / (depth * build.seat[1])
        r = np.maximum(0.001, np.hypot(a, b))
        height = y + 11 * b / r - hem
        target = np.clip(0.977 - height * 0.0015, 0.76, 1.02)
        tuck = ease(height, -43, 10) * np.maximum(0, 1 - target / r)
        x -= x * tuck
        z -= (z - centre) * tuck
