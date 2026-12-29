"""Shared hand skin in the studio rig's bind frame, in millimetres."""
import numpy as np
from jacket import web
from mesh import along, centres, ease, mix, patch, pieces, power, rgb, skin_uv, unit, weights
from portrait import skin_tone
from style import mascot, name


def hand(s, forearm):
    first = len(pieces)
    suffix = '_L' if s > 0 else '_R'
    glove = mascot or name in ('vega', 'bram', 'lux', 'zuri', 'ash', 'tess', 'odell')
    shade, uv = (web, None) if glove else (skin_tone, skin_uv)
    # Sami's knit half gloves cover the palm and the first finger joint.
    knit = name == 'sami'
    if knit:
        shade, uv = web, None
    wrist = centres['hand' + suffix]
    palm = weights('hand' + suffix)
    lower = weights('forearm' + suffix)
    axis = unit(np.array([s*.68, -.68, .27]))
    back = np.array([s, 1., 0.]) / np.sqrt(2)
    radial = np.cross(axis, back) * s

    # One skin from under the cuff to the knuckles. Broaden across the
    # wrist bones, narrow at the crease, then flatten across the metacarpals.
    # Distance, half span, half depth, dorsal offset, radial offset.
    stations = [
        (-63, 33, 29, 0, 0), (-50, 35, 30, 0, 0), (-39, 34, 28, 0, 0),
        (-29, 32, 26, 0, 0), (-19, 30.5, 24, 0, 0), (-11, 31, 23, .5, 0),
        (-5, 31.5, 22, 1, .2), (1, 30, 21, 1, .5), (6, 30, 20, 1, 1),
        (13, 32, 20, 1.5, 2), (22, 36, 20, 1, 3), (31, 39, 20, -.5, 3),
        (41, 40, 19, -.7, 2), (51, 40, 17, 0, 1), (61, 39, 14.5, 0, 0),
    ]
    if forearm is not None:
        stations[0] = (-63, 36.5, 33, 0, 0)
    h, span, depth, offset, shift = np.array(stations).T[:, :, None]
    # Redistribute the circumference to feed eight edges per knuckle on
    # each face of the hand. Keep the rounded cross section at the wrist.
    t = along(-np.pi, np.pi, 65)
    fan = np.sign(t)*np.arccos(power(1-2*np.abs(t)/np.pi, 1/.84))
    t = t + (fan-t)*.86*ease(h, 8, 61)
    width = shift + span * power(np.cos(t), .84)
    # The little finger starts closer to the wrist than the index.
    length = h - ease(h, 13, 61) * 19*ease(width, 2, -31)
    dorsal = power(np.sin(t), .84)
    height = offset + depth * dorsal
    # Thumb pad and heel of the palm, with a shallow central hollow.
    belly = ease(h, 3, 32) * (1 - ease(h, 43, 79))
    height -= belly * ease(-dorsal, .15, 1) * (
        5*np.exp(-((width-20)/14)**2) + 2*np.exp(-((width+23)/12)**2) - 2)
    for u in (-27, -9, 9, 27):
        ridge = np.exp(-((width-u)/6)**2) * ease(dorsal, .3, 1)
        height += ridge * 1.6*ease(h, 2, 52)
    thumb = ease(width, 12, 36)*ease(h, 6, 32)*(1-ease(h, 35, 62))
    width += 3*thumb
    body = wrist + length[..., None]*axis + width[..., None]*radial + height[..., None]*back
    binding = mix(lower, palm, ease(length, -54, 35))
    binding = mix(binding, weights('thumb_01'+suffix), .39*thumb)
    if forearm is not None:
        # The sleeve starts at -pi/2. Match the wrist seam at -pi and
        # split each forearm segment into two triangles at the denser ring.
        count = len(forearm)-1
        edge = forearm[(np.arange(len(body[0]))//2-count//4) % count]
        patch(np.stack((edge, body[0])), skin_tone, lower, skin_uv, flip=s>0)

    # Leave a socket on the radial edge. Its exact positions and weights
    # become the start ring of the thumb, so the seam follows the fold.
    lo, hi = 9, 13
    for rows, cols in ((slice(lo+1), slice(None)), (slice(hi,None), slice(None)),
                       (slice(lo,hi+1), slice(28)), (slice(lo,hi+1), slice(37,None))):
        patch(body[rows,cols], shade, binding[rows,cols], uv, flip=s>0)
    rim = ([(lo,x) for x in range(32,38)] + [(j,37) for j in range(lo+1,hi)] +
           [(hi,x) for x in range(37,26,-1)] + [(j,27) for j in range(hi-1,lo,-1)] +
           [(lo,x) for x in range(27,33)])
    rim = tuple(np.array(rim).T)
    fingers = ('index', 'middle', 'ring', 'pinky')
    roots = np.array([centres[d+'_01'+suffix] for d in fingers])
    webs = (roots[:-1]+roots[1:])*.5 - 8*axis

    # The same bone centres and terminal reach are used by the bar, ladder
    # and grip solvers. Blend a continuous surface across each bending joint.
    for digit, r in zip(('thumb', 'index', 'middle', 'ring', 'pinky'), (13, 10.8, 11, 10, 9)):
        bones = [digit + '_0' + str(i) + suffix for i in (1, 2, 3)]
        a, b, c = [centres[k] for k in bones]
        tip = c + (c-b)*.77
        direction = unit(c-a)
        cross = np.cross(direction, back)*s
        u, v, end = [np.linalg.norm(p-a) for p in (b, c, tip)]
        thumb = digit == 'thumb'
        sections = [
            (0, 1.06),
            (5, .98), (u*.52, .91), (u-5, .89), (u-2, .92), (u, .94),
            (u+3, .91), (u+6, .85), ((u+v)/2, .82), (v-4, .80),
            (v-1, .83), (v+1, .83), (v+4, .79), (v+(end-v)*.63, .77), (end, .74)
        ]
        for angle in (.38, .75, 1.12, np.pi*.5):
            sections.append((end + r*.74*np.sin(angle), .74*np.cos(angle)))
        h, width = np.array(sections).T[:, :, None]
        t = along(0, 2*np.pi, 29 if thumb else 17)
        if thumb:
            # The web sits further along the thumb than its outer edge.
            base = 5 + 6*(1-np.cos(t))
            h = h + base * np.maximum(0, 1 - h/(u-5))
        radius = r * width
        # Soft pad opposite the nail and a broader first knuckle.
        face = np.sin(t)
        high = radius * face * (1 + .07*ease(h, v, end)*np.maximum(-face, 0))
        wide = radius * np.cos(t) * (.96 if thumb else .80+.08*ease(h,0,10))
        points = a + h[...,None]*direction + wide[...,None]*cross + high[...,None]*back
        w = mix(palm, weights(bones[0]), ease(h, -10, 17 if thumb else 10))
        w = mix(w, weights(bones[1]), ease(h, u-6, u+6))
        w = mix(w, weights(bones[2]), ease(h, v-5, v+5))
        w = np.broadcast_to(w, (*points.shape[:2],len(palm)))
        if thumb:
            start = body[rim]
            # A smooth saddle between thumb and index.
            mid = (start + points[0])*.5 + (3.3+1.8*np.cos(t))[:,None]*radial
            mid += 2*np.sin(t)[:,None]*back
            patch(np.stack((start, mid, points[0])), shade,
                  np.stack((binding[rim], .5*(binding[rim]+w[0]), w[0])), uv, flip=s>0)
        else:
            # The four finger loops meet at shared web vertices. Split the
            # dorsal and palm halves only at the last metacarpal section.
            i = fingers.index(digit)
            root = points[0] - 9*axis + 1.7*np.sin(t)[:,None]*back
            if i:
                root[0] = root[-1] = webs[i-1]
            if i < 3:
                root[8] = webs[i]
            for start, arc in ((32+8*i, slice(0,9)), (24-8*i, slice(8,17))):
                boundary = slice(start,start+9)
                patch(np.stack((body[-1,boundary], root[arc], points[0,arc])), shade,
                      np.stack((binding[-1,boundary], np.tile(palm,(9,1)), w[0,arc])), uv, flip=s>0)
        # A tonal nail on the dorsal side, flush with the fingertip.
        nail = ease(face, .63, .9)*ease(h, v+2, v+7)*(1-ease(h, end+2, end+6))
        tone = shade if glove else mix(rgb(shade), [251,186,161], .35*nail)
        skin_map = uv
        if knit:
            bare = h > u*(.62 if thumb else .72)
            nails = mix(skin_tone, [251,186,161], .35*nail)
            tone = np.where(bare[...,None], nails, rgb(web))
            tone = np.broadcast_to(tone, points.shape)
            skin_map = np.where(bare[...,None], skin_uv, [2000, 2000])
            skin_map = np.broadcast_to(skin_map, (*points.shape[:2], 2))
        patch(points, tone, w, skin_map, flip=s>0)
    soften_saddle(first, wrist, radial, axis)


def soften_saddle(first, wrist, radial, axis):
    """Relax the corners where the thumb opens out of the palm."""
    skin = pieces[first:]
    pos = np.concatenate([part[0] for part in skin])
    # Join matching section boundaries for the smoothing pass.
    _, unique, ids = np.unique(pos.round(3), axis=0, return_index=True, return_inverse=True)
    points = pos[unique]
    radius = (points-wrist) @ radial
    length = (points-wrist) @ axis
    smooth = ease(radius, 15, 32)*ease(length, 2, 18)*(1-ease(length, 47, 61))
    starts = np.cumsum([0]+[len(part[0]) for part in skin])
    faces = ids[np.concatenate([part[1]+start for start, part in zip(starts, skin)])]
    src, dst = faces.ravel(), np.roll(faces, 1, axis=1).ravel()
    count = np.bincount(src, minlength=len(points))
    amount = .52*smooth[:, None]
    for _ in range(5):
        total = np.zeros_like(points)
        np.add.at(total, src, points[dst])
        points += amount*(total/np.maximum(1, count[:, None])-points)
    for start, part in zip(starts, skin):
        part[0][:] = points[ids[start:start+len(part[0])]]
