"""Soft sculpture and expression tools. Work in the studio bind frame in mm."""

import numpy as np
from jacket import torso
from mesh import (
    along,
    cord,
    ease,
    folder,
    mix,
    oval,
    patch,
    power,
    rgb,
    unit,
    vec,
    weights,
)
from numpy import cos, pi, sin
from PIL import Image
from scipy.interpolate import PchipInterpolator

dark, white, gold = '1e162c', 'fff6dc', 'ffbc20'
head = 'head'
gloss = [1960, 2000]
sides = (-1, 1)


def body(p):
    # Keep shoulder motion local to the sleeves. Blend tall flexible costumes
    # through the neck, reaching full head motion before the facial features.
    y = p[:, 1]
    w = mix(torso(p), weights('chest'), ease(y, 1190, 1390))
    w = mix(w, weights('neck'), 0.68 * ease(y, 1400, 1510))
    return mix(w, weights(head), ease(y, 1430, 1555))


def bake_maps():
    from mascot_faces import iris_tile

    # A seamless, fine stipple across the costumes. Keep shiny hard surfaces
    # and the cornea separate. No human skin or hair shading on enamel.
    y, x = np.indices((512, 512))
    noise = np.random.default_rng(43).normal(0, 1.7, x.shape)
    fabric = noise + sin(x * pi / 4) * sin(y * pi / 4) * 2
    im = Image.new('RGB', (2048, 2048), 'white')
    swatch = Image.fromarray(np.clip(252 + fabric, 0, 255).astype('u1'))
    im.paste(swatch.resize((1024, 1024)), (0, 0))
    im.paste(Image.fromarray(iris_tile()), (1360, 1542))
    im.save(folder / 'shell.jpg', quality=95, subsampling=0)
    rough = Image.new('RGB', (512, 512), (0, 154, 0))
    rough.paste((0, 91, 0), (340, 385, 490, 470))
    rough.paste((0, 68, 0), (485, 492, 495, 507))
    rough.save(folder / 'finish.png')
    normal = Image.new('RGB', (1024, 1024), (128, 128, 255))
    dy, dx = np.gradient(fabric * 0.032)
    normal.paste(Image.fromarray(np.rint(127.5 + 127.5 * unit(vec(-dx, dy, 1))).astype('u1')), (0, 0))
    normal.save(folder / 'grain.png')


def turn(angle):
    return np.array([[cos(angle), sin(angle), 0], [-sin(angle), cos(angle), 0], [0, 0, 1]])


def puff(c, r, color, rig=head, angle=0, n=20, shiny=False):
    oval(c, r, color, rig, n, max(6, n // 2), axes=turn(angle), uv=gloss if shiny else None, ao=0.72)


def block(c, r, color, rig=head, e=0.32, angle=0, n=32, shiny=False):
    a = along(-pi, pi, n + 1)
    b = along(-pi / 2, pi / 2, n // 2 + 1)[:, None]
    p = power(vec(sin(a) * cos(b), sin(b), cos(a) * cos(b)), e)
    patch((p * r) @ turn(angle) + c, color, rig, gloss if shiny else None, ao=0.75)


def line(path, r, color, rig=head, n=9, m=None, axis=(0, 0, 1), flat=1):
    cord(path, r, color, rig, n, m or max(len(path), 10), ref_axis=axis, flat=flat, ao=0.65)


def ellipse(c, rx, ry, r, color, rig=head, angle=0):
    a = along(-pi, pi, 49)
    line(vec(rx * cos(a), ry * sin(a), 0) @ turn(angle) + c, r, color, rig)


def star(c, r, color, rig=body, points=5, rotate=0, depth=6):
    a = along(0, 2 * pi, 2 * points + 1) + rotate
    radius = np.where(np.arange(2 * points + 1) % 2, 0.52, 1) * r
    v = np.array([0, 0.90, 1, 0.98, 0.88, 0])[:, None]
    z = depth * np.array([-1, -1, -0.6, 0.26, 0.7, 1.18])[:, None]
    patch(vec(v * radius * sin(a), v * radius * cos(a), z) + c, color, rig, flip=True)


class Form:
    """A closed loft with matching attachment coordinates for trim and faces."""

    def __init__(self, rows, bottom, top=None, rig=body, e=1, n=48, m=32, paint=None, features=None):
        data = np.array(rows)
        self.rig, self.e, self.paint = rig, e, paint
        self.lo, self.hi = data[0, 0], data[-1, 0]
        self.profile = PchipInterpolator(data[:, 0], data[:, 1:])
        h = np.unique(np.r_[data[:, 0], along(self.lo, self.hi, m)])[:, None]
        t = along(-pi, pi, n + 1)
        self.bottom, self.top = rgb(bottom), rgb(top or bottom)

        def panel(t):
            k = (h - self.lo) / (self.hi - self.lo)
            shade = self.shade(h, t)
            uv = vec(512 + 154 * t, 990 - 966 * k)
            patch(self.at(h, t), shade, rig, uv, ao=0.77)

        if features:
            from mascot_faces import Face

            assert n % 4 == 0
            panel(t[: n // 4 + 1])
            panel(t[3 * n // 4 :])
            Face(self, features).build(h, t[n // 4 : 3 * n // 4 + 1])
        else:
            panel(t)

    def shade(self, h, t):
        k = (h - self.lo) / (self.hi - self.lo)
        color = mix(self.bottom, self.top, ease(k, 0, 0.87)) * (1 - 0.06 * sin(3 * t) ** 2)[..., None]
        return self.paint(h, t, color) if self.paint else color

    def section(self, h):
        dims = np.moveaxis(self.profile(np.clip(h, self.lo, self.hi)), -1, 0)
        return (*dims, 0) if len(dims) == 3 else dims

    def at(self, h, a, d=0):
        w, b, z, x = self.section(h)
        return vec(x + (w + d) * power(sin(a), self.e), h, z + (b + d) * power(cos(a), self.e))

    def face(self, x, y, d=0):
        w, b, z, c = self.section(y)
        u = np.abs((x - c) / np.maximum(w, 0.01))
        return vec(x, y, z + b * np.maximum(0, 1 - u ** (2 / self.e)) ** (self.e / 2) + d)

    def band(self, lo, hi, col, d=5, tilt=0, waves=0, a=-pi, b=pi):
        t = along(a, b, 65)
        s = along(0, 1, 8)[:, None]
        h = lo + tilt * sin(t) + waves * cos(t * 8) + s * (hi - lo)
        patch(self.at(h, t, d * (1.15 - 0.35 * abs(2 * s - 1) ** 5)), col, self.rig, ao=0.7)

    def seam(self, h, r, col, tilt=0, waves=0, d=3):
        t = along(-pi, pi, 61)
        line(self.at(h + tilt * sin(t) + waves * cos(8 * t), t, d), r, col, self.rig, axis=(0, 1, 0))

    def badge(self, y, r, col, mark, back=False, d=3):
        k = -1 if back else 1
        c = self.at(y, pi if back else 0, d)
        puff(c, [r, r, 13], col, self.rig, n=28)
        puff(c + [0, 0, k * 9], [r * 0.85, r * 0.85, 10], dark, self.rig, n=28)
        star(c + [0, 0, k * 20], r * 0.69, mark, self.rig)


def trunk(w, d, hue, light, waist=164, base=182, neck=86, e=0.92):
    return Form(
        [
            (896, 0, 0, -14),
            (908, base - 10, 128, -14),
            (945, base, 143, -14),
            (1040, 0.52 * (base + waist), 138, -9),
            (1150, waist, d * 0.87, -4),
            (1340, w, d, -5),
            (1410, w, d, -11),
            (1484, w * 0.81, d * 0.84, -17),
            (1514, neck, 82, -18),
            (1564, neck * 0.78, 70, -13),
            (1570, 0, 0, -13),
        ],
        hue,
        light,
        e=e,
    )


def scarf(form, hue, trim, y=1470):
    form.band(y - 54, y + 4, hue, 14, tilt=11)
    form.seam(y - 51, 6, trim, tilt=11, d=12)
    form.seam(y - 4, 10, hue, tilt=11, d=12)
    c = form.at(y - 31, 0.49, 15)
    for s in sides:
        line(
            [c + [0, 0, -4], c + [15 + s * 22, -52, 11], c + [s * 42, -116 + 20 * s, 26]],
            [12, 24, 8],
            hue,
            body,
            flat=0.46,
        )
    puff(c, [34, 31, 31], hue, body)


def bow(form, y, col, knot):
    c = form.at(y, 0, 14)
    for s in sides:
        block(c + [s * 48, 0, -3], [41, 39, 20], col, body, 0.52, s * 0.14)
        puff(c + [s * 36, 4, 15], [19, 4, 4], dark, body, angle=s * 0.34)
    block(c + [0, 0, 17], [24, 29, 19], knot, body, 0.62)
