"""Bind-space tailoring primitives. Distances in millimetres, Y up, +Z forward."""

import json
import sys
from pathlib import Path

import numpy as np
from numpy import abs, cos, pi, sin, sqrt, stack
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

folder = Path(sys.argv[1])
ref = json.loads((folder / 'data.json').read_text())
pos = np.array(ref['pos']) * 1000
tri = np.array(ref['tri']).reshape(-1, 3)
# Identify the sewn pieces across UV splits in this specific fitted source.
_, ix = np.unique(pos, axis=0, return_inverse=True)
a, b = ix[tri].ravel(), ix[tri[:, [1, 2, 0]]].ravel()
_, islands = connected_components(
    coo_matrix((np.ones_like(a), (a, b)), shape=(ix.max() + 1,) * 2), directed=False
)
parts = np.argsort(np.argsort(-np.bincount(islands[ix])))[islands[ix]]
assert (parts == 1).sum() == 4139
joints = ref['bone']
skin = np.zeros((len(pos), len(joints)))
np.add.at(skin, (np.arange(len(pos))[:, None], ref['ids']), ref['wt'])
skin /= skin.sum(1, keepdims=True)


def weights(name):
    return np.eye(len(joints))[joints.index(name)]


def transfer(part):
    ids = np.where(np.isin(parts, part))[0]
    tree = cKDTree(pos[ids])

    def sample(p):
        dist, nearest = tree.query(p, k=8)
        w = (1 + dist**2) ** -1.45
        return (skin[ids[nearest]] * (w / w.sum(-1, keepdims=True))[..., None]).sum(-2)

    return sample


def ease(t, a=0, b=1):
    x = np.clip((t - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


def mix(a, b, s):
    return a + (b - a) * np.asarray(s)[..., None]


def rgb(c):
    return np.array(list(bytes.fromhex(c)), dtype=float) if isinstance(c, str) else np.asarray(c)


def unit(p):
    return p / np.maximum(1.0e-10, np.linalg.norm(p, axis=-1, keepdims=True))


def power(x, e):
    return np.sign(x) * abs(x) ** e


def vec(*xyz):
    return stack(np.broadcast_arrays(*xyz), axis=-1)


def profile(rows, h):
    r = np.array(rows, dtype=float)
    return np.moveaxis(PchipInterpolator(r[:, 0], r[:, 1:])(h), -1, 0)


def along(start, stop, n):
    return np.linspace(start, stop, n)


pieces = []
blink = {}
size = 2048
skin_uv = [2016, 1912]


def add(p, faces, color, bone, uv=None, flip=False, ao=1):
    points = p.reshape(-1, 3)
    faces = faces.reshape(-1, 3)
    if flip:
        faces = faces[:, ::-1]
    if isinstance(bone, str):
        bone = weights(bone)
    if callable(bone):
        bone = bone(points)

    def expand(data, d):
        return np.broadcast_to(np.asarray(data).reshape(-1, d), (len(points), d))

    pieces.append(
        (
            points,
            faces,
            expand(np.broadcast_to(rgb(color), p.shape), 3),
            expand(bone, len(joints)),
            expand([2000, 2000] if uv is None else uv, 2),
            expand(ao, 1),
        )
    )


def patch(p, color, bone, uv=None, flip=False, ao=1):
    rows, cols = p.shape[:2]
    k = np.arange((rows - 1) * cols).reshape(-1, cols)[:, :-1].ravel()
    faces = np.concatenate([vec(k, k + 1, k + cols), vec(k + cols, k + 1, k + cols + 1)])
    add(p, faces, color, bone, uv, flip, ao)


def rings(rows, bone, color, n=32, flip=False, ao=1):
    # Ordered section list: height, half-width, half-depth, depth offset, optional X offset.
    data = np.array(rows, dtype=float)
    y, w, d, z = data.T[:4, :, None]
    x = data[:, 4, None] if data.shape[1] > 4 else 0
    t = along(-pi, pi, n + 1)
    patch(vec(x + w * sin(t), y, z + d * cos(t)), color, bone, flip=flip, ao=ao)


def oval(c, s, color, bone, n=12, m=8, axes=None, uv=None, ao=1):
    a = along(-pi, pi, n + 1)
    b = along(-pi / 2, pi / 2, m + 1)[:, None]
    p = vec(sin(a) * cos(b), sin(b), cos(a) * cos(b)) * s
    if axes is not None:
        p = p @ axes
    patch(p + c, color, bone, uv, ao=ao)


def cord(control, radii, color, bone, n=8, m=None, ref_axis=(0, 0, 1), flat=1, ao=1):
    """A swept, tapered and optionally flattened curve with an elliptical section."""
    path = np.array(control, float)
    u = np.linspace(0, 1, len(path))
    v = np.linspace(0, 1, m or len(path))
    curve = CubicSpline(u, path)
    c, tangent = curve(v), unit(curve(v, 1))
    a = unit(np.cross(tangent, ref_axis))
    b = np.cross(a, tangent)
    r = np.interp(v, u, np.broadcast_to(radii, len(path)))[:, None, None]
    t = along(-pi, pi, n + 1)[None, :, None]
    q = c[:, None] + r * (a[:, None] * sin(t) + b[:, None] * flat * cos(t))
    patch(q, color, bone, ao=ao)


def export():
    from embreex.mesh_construction import TriangleMesh
    from embreex.rtcore_scene import EmbreeScene

    p, f, c, w, uv, oc = zip(*pieces)
    f = np.concatenate([idx + i for idx, i in zip(f, np.cumsum([0] + [len(q) for q in p]))])
    delta = np.concatenate([blink.get(i, np.zeros_like(v)) for i, v in enumerate(p)])
    p, c, w, uv, oc = map(np.concatenate, (p, c, w, uv, oc))
    normal = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    good = np.linalg.norm(normal, axis=1) > 1e-6
    used, f = np.unique(f[good], return_inverse=True)
    p, c, w, uv, oc = (q[used] for q in (p, c, w, uv, oc))
    # Weld averaged normals at section seams (including the old UV islands).
    _, ids = np.unique(p.round(3), axis=0, return_inverse=True)
    ns = np.zeros_like(p)
    for j in range(3):
        np.add.at(ns, ids[f[:, j]], normal[good])
    n = unit(ns[ids])
    bad = np.linalg.norm(n, axis=1) < 0.9
    if bad.any():
        n[bad] = n[~bad][cKDTree(p[~bad]).query(p[bad])[1]]
    # Short-range ambient occlusion, evaluated once. Keep limbs out of
    # each other's shadow at runtime by limiting the falloff distance.
    scene = EmbreeScene()
    _mesh = TriangleMesh(scene, p.astype('f'), f.astype('i'))
    rng = np.random.default_rng(41)
    tangent = unit(np.cross(n, np.where((abs(n[:, 1]) < 0.9)[:, None], [0, 1, 0], [1, 0, 0])))
    bitangent = np.cross(n, tangent)
    jitter = rng.uniform(0, 2 * pi, (len(p), 1))
    shade = np.zeros_like(oc)
    rays = 48
    for i in range(rays):
        t, r = i * 2.399963 + jitter, sqrt((i + 0.5) / rays)
        v = n * sqrt(1 - r * r) + r * (tangent * cos(t) + bitangent * sin(t))
        dist = scene.run((p + n * 0.5).astype('f'), v.astype('f'), query='DISTANCE')
        shade[:, 0] += np.maximum(0, 1 - dist / 75) ** 2 / rays
    c = np.clip(c / 255, 0, 1)
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    c *= 1 - np.clip(shade * oc, 0, 1) * [0.84, 0.82, 0.77]
    ids = np.argsort(-w, axis=1)[:, :4]
    w = np.take_along_axis(w, ids, axis=1)
    w = np.rint(w * 255 / w.sum(1, keepdims=True)).astype(int)
    w[:, 0] += 255 - w.sum(1)
    assert np.min(w) >= 0 and np.max(w) <= 255
    p = (np.c_[p * 0.001, np.ones(len(p))] @ np.linalg.inv(np.array(ref['mat']).reshape(4, 4)))[:, :3].astype(
        '<f4'
    )

    def save(key, arr, dtype):
        assert np.isfinite(arr).all(), key
        arr.astype(dtype).tofile(folder / key)

    save('POSITION', p, '<f4')
    delta = ((delta[used] * 0.001) @ np.linalg.inv(np.array(ref['mat']).reshape(4, 4)[:3, :3])).astype('<f4')
    save('blink', delta, '<f4')
    save('NORMAL', np.rint(np.c_[n, np.zeros(len(n))] * 127), 'i1')
    save('COLOR_0', np.rint(np.c_[c, np.ones(len(n))] * 65535), '<u2')
    save('TEXCOORD_0', np.rint(np.clip(uv / size, 0, 1) * 65535), '<u2')
    save('WEIGHTS_0', w, 'u1')
    save('JOINTS_0', ids, 'u1')
    save('indices', f, '<u4' if len(p) > 65535 else '<u2')
    info = {
        'vertices': len(p),
        'triangles': len(f),
        'blink': {'min': delta.min(0).tolist(), 'max': delta.max(0).tolist()},
        'min': p.min(0).tolist(),
        'max': p.max(0).tolist(),
    }
    (folder / 'stats.json').write_text(json.dumps(info))
