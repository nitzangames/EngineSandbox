"""Fit one continuous surface to each studio outfit for distant players.

Run through crowd.mjs. The source has many layers (even each lace is
separate). Surface simplification alone can leave a boot and lose a limb.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes


def fit(folder):
    # Sample long triangles as well as vertices, including across UV seams.
    source = np.fromfile(folder / 'source', '<f4').reshape(-1, 16)
    faces = np.fromfile(folder / 'faces', '<u4').reshape(-1, 3)
    tex = np.asarray(Image.open(folder / 'shell.jpg').resize((256, 256)), float) / 255
    tex = np.where(tex <= .04045, tex / 12.92, ((tex + .055) / 1.055) ** 2.4)
    data = source[:, :8]
    # The picture at its full size, for the colours (crowdColour.mjs reads plain bytes).
    full = np.asarray(Image.open(folder / 'shell.jpg').convert('RGB'))
    full.tofile(folder / 'texture')
    np.array(full.shape[1::-1], '<u4').tofile(folder / 'texture-size')
    for _ in range(6):
        a, b, c = faces.T
        p = data[:, :3]
        edges = np.stack([p[a]-p[b], p[b]-p[c], p[c]-p[a]])
        big = np.max(np.sum(edges**2, axis=2), axis=0) > .014**2
        if not big.any():
            break
        f = faces[big]
        n = len(data)
        mid = np.arange(n, n+f.size).reshape(f.shape)
        start, end = f.ravel(), np.roll(f, -1, axis=1).ravel()
        data = np.vstack((data, (data[start]+data[end])*.5))
        faces = np.concatenate([mid, np.stack((f, mid, np.roll(mid, 1, axis=1)), axis=2).reshape(-1, 3)])

    points = data[:, :3]
    # A centimetre grid lets thin seams close without joining adjacent limbs.
    step = .01
    lo = points.min(axis=0)-.06
    ijk = np.rint((points-lo)/step).astype(int)
    mask = np.zeros(ijk.max(axis=0)+7, bool)
    mask[tuple(ijk.T)] = True
    mask = nd.binary_dilation(mask, iterations=2)
    mask = nd.binary_fill_holes(mask)
    mask = nd.binary_erosion(mask, iterations=2)
    labels, _ = nd.label(mask)
    sizes = np.bincount(labels.ravel())
    sizes[0] = 0
    mask = sizes[labels] > 24
    density = nd.gaussian_filter(mask.astype('f'), .85)
    # In bind pose the trouser legs almost touch. Open the inseam *after*
    # filtering so opposite knees never share a surface during a stride.
    x = lo[0] + step*np.arange(mask.shape[0])
    density[abs(x) < .013, :round((.79-lo[1])/step), :] = 0
    v, f, normals, _ = marching_cubes(density, .45, gradient_direction='ascent', allow_degenerate=False)
    v = v*step+lo
    d, near = cKDTree(points).query(v, k=4)
    uv = np.clip((data[:, 3:5]*256).astype(int), 0, 255)
    rgb = data[:, 5:8]*tex[uv[:, 1], uv[:, 0]]
    weight = 1/(.00001+d**2)
    rgb = np.sum(rgb[near]*weight[:, :, None], axis=1)/weight.sum(axis=1)[:, None]
    # Use the closest source vertex's actual influences, including overlap
    # between hip and spine, cuffs and elbows, and heel and forefoot.
    joints = source[cKDTree(source[:, :3]).query(v)[1], 8:]
    np.column_stack((v, normals, rgb, joints)).astype('<f4').tofile(folder / 'vertices')
    f.astype('<u4').tofile(folder / 'triangles')


for path in sys.argv[1:]:
    fit(Path(path))
