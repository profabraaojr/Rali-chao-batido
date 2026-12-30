"""Shape of the Tiziu, an original compact hatch. See surface.py for the coordinates."""

import math

import numpy as np

import sticker
from surface import Body, Detail, Mesh, Outline, panel, resample, rounded, smoothstep, unit

FRONT, REAR = 1.22, -1.22  # axles
WHEEL_RADIUS = 0.305
ARCH = 0.372
AXLE_HEIGHT = WHEEL_RADIUS
TRACK = 1.44
STICKER_SCALE = 0.00047  # metres for each pixel of the picture

MATERIALS = ('paint', 'plate', 'badge', 'black', 'plastic', 'glass', 'lens', 'reverse', 'red', 'amber', 'metal', 'rubber', 'rim', 'caliper',
             'cloth', 'lining', 'carpet', 'cage', 'belt', 'dial_rpm', 'dial_speed', 'name', 'sticker')


def side_profile():
    return rounded(
        [
            (1.66, 0.205, 0.03),
            (1.775, 0.29, 0.06),
            (1.80, 0.50, 0.30),
            (1.765, 0.735, 0.045),
            (1.36, 0.838, 0.9),
            (0.80, 0.915, 0.10),
            (0.13, 1.350, 0.20),
            (-0.45, 1.408, 1.6),
            (-1.10, 1.385, 1.4),
            (-1.43, 1.335, 0.07),
            (-1.745, 0.90, 0.10),
            (-1.785, 0.62, 0.5),
            (-1.765, 0.33, 0.10),
            (-1.68, 0.205, 0.03),
        ],
        spacing=0.02 / Detail.scale,
    )


def half_width(l, z):
    l, z = np.asarray(l, float), np.asarray(z, float)
    # Lower body: almost upright, widest just below the waist.
    lower = 0.788 - 0.12 * np.maximum(0, 0.60 - z) ** 2 - 0.35 * np.maximum(0, 0.32 - z)
    # A step along the waist catches the light from nose to tail.
    waist = 0.80 + 0.02 * smoothstep(1.6, -1.6, l)
    step = 0.011 * smoothstep(waist - 0.006, waist + 0.012, z) * smoothstep(1.05, 0.65, l) * smoothstep(-1.68, -1.35, l)
    # Glass house: leans inwards and narrows to the rear.
    above = np.maximum(0, z - 0.875)
    glass = 0.36 * above + 0.12 * above**2 + 0.035 * smoothstep(0.2, -1.6, l) * smoothstep(0.88, 1.2, z)
    ends = 0.075 * np.maximum(0, (l - 0.95) / 0.85) ** 2 + 0.05 * np.maximum(0, (-l - 1.0) / 0.78) ** 2
    result = lower - step - glass - ends
    # Boxed arches.
    for axle in (FRONT, REAR):
        distance = np.hypot((l - axle), (z - AXLE_HEIGHT))
        flare = smoothstep(0.50, 0.425, distance) * smoothstep(0.80, 0.70, z)
        # The flare melts into the bumpers and, at the foot, into the sill.
        flare = flare * smoothstep(1.70, 1.57, np.abs(l)) * (0.45 + 0.55 * smoothstep(0.22, 0.40, z))
        result = result + flare * (0.836 - result) * 0.94
    return result


def corner_radius(l, z):
    nose = smoothstep(1.45, 1.75, l) + smoothstep(-1.45, -1.72, l)
    roof = smoothstep(0.95, 1.2, z)
    return 0.045 + 0.03 * nose + 0.005 * roof


def crown(l, z):
    return 0.03 * smoothstep(0.55, 0.85, z)


def sweep(l, z):
    front = 0.095 * smoothstep(1.35, 1.78, l)
    screen = 0.045 * smoothstep(0.90, 1.0, z) * smoothstep(-0.2, 0.3, l)
    rear = -0.05 * smoothstep(-1.15, -1.7, l)
    return front + screen + rear


def window_outlines(body):
    """Edges of windscreen and rear window (in u, x), door window and quarter window (in l, z)."""
    mark = body.mark

    def edge(u):
        return float(body.seam(np.array([u]))[0][0])

    glass_u0, glass_u1 = mark(0.755, 0.944), mark(0.165, 1.327)
    e0, e1 = edge(glass_u0) - 0.035, edge(glass_u1) - 0.035
    windscreen = rounded(
        [(glass_u0, -e0, 0.05), (glass_u1, -e1, 0.06), (glass_u1, e1, 0.06), (glass_u0, e0, 0.05)]
    )
    rear0, rear1 = mark(-1.505, 1.235), mark(-1.70, 0.965)
    r0, r1 = edge(rear0) - 0.10, edge(rear1) - 0.10
    rear_glass = rounded(
        [(rear0, -r0, 0.05), (rear1, -r1, 0.05), (rear1, r1, 0.05), (rear0, r0, 0.05)]
    )
    window = rounded(
        [(0.40, 0.915, 0.02), (0.035, 1.205, 0.06), (-0.27, 1.262, 0.4), (-0.525, 1.266, 0.03), (-0.572, 0.905, 0.03)]
    )
    quarter = rounded(
        [(-0.70, 0.912, 0.03), (-0.655, 1.262, 0.03), (-1.10, 1.248, 0.07), (-1.325, 0.945, 0.05), (-1.30, 0.918, 0.03)]
    )
    return windscreen, rear_glass, window, quarter


def build_body_parts(meshes, left_side):
    """Central skin into one set of meshes; wing, door and frame of the left side into another."""
    body = Body(side_profile(), half_width, corner_radius, crown, sweep)
    normal = body.gradient
    mark = body.mark

    # ---- Marks along the profile.
    bottom, tail = mark(1.72, 0.25), mark(-1.73, 0.25)
    screen_low = mark(0.80, 0.915)
    front_u = body.stations(bottom, tail, step=0.05, angle=0.17)
    seam_x, seam_p = body.seam(front_u)
    edge = lambda u: np.interp(u, front_u, seam_x)

    def along(u0, u1, margin):
        """Points beside the seam on the left, from u0 to u1, some way inside it."""
        u = body.stations(u0, u1)
        return np.stack([u, edge(u) - margin], axis=1)

    mirrored = lambda left: resample(np.concatenate([left, left[::-1] * [1, -1]]), 0.075)
    top = dict(lift=body.top, normal=normal)
    side = dict(lift=body.side, normal=normal)
    skin = dict(points=body.rows(bottom, tail), backing='black')
    flank = dict(points=flank_points(), backing='black')
    # A lid needs no flange: the one of its frame already closes the gap.
    lids, doors = {**skin, 'backing': None}, {**flank, 'backing': None}

    # ---- Openings of the central skin.
    bonnet_low, bonnet_high = mark(1.755, 0.742), mark(0.86, 0.907)
    bonnet = mirrored(along(bonnet_low, bonnet_high, 0.028))

    windscreen, rear_glass, window, quarter = window_outlines(body)
    lamp0, lamp1 = mark(1.80, 0.535), mark(1.775, 0.69)
    lamps = [
        rounded([(lamp0, s * 0.415, 0.015), (lamp1, s * 0.415, 0.015), (lamp1, s * 0.665, 0.03),
                 (lamp0, s * 0.675, 0.03)], 0.015)
        for s in (1, -1)
    ]
    grille = rounded(
        [(lamp0, -0.385, 0.012), (lamp1, -0.385, 0.012), (lamp1, 0.385, 0.012), (lamp0, 0.385, 0.012)]
    )

    lid0, lid1 = mark(-1.462, 1.295), mark(-1.785, 0.50)
    lid_belt = mark(-1.755, 0.86)
    upper = along(lid0, lid_belt, 0.045)
    lid_left = rounded(
        [(lid0, 0.0), (lid0, upper[0, 1], 0.05), *[tuple(p) for p in upper[1:-1]],
         (lid_belt, upper[-1, 1], 0.03), (lid_belt + 0.03, 0.50, 0.03), (lid1, 0.48, 0.04), (lid1, 0.0)],
        closed=False,
    )
    lid = np.concatenate([lid_left, (lid_left[::-1] * [1, -1])[1:-1]])
    tail0, tail1 = mark(-1.765, 0.82), mark(-1.788, 0.565)
    tail_lamps = [
        rounded([(tail0, s * 0.525, 0.012), (tail0, s * 0.70, 0.02), (tail1, s * 0.70, 0.02),
                 (tail1, s * 0.505, 0.012)], 0.015)
        for s in (1, -1)
    ]

    # ---- Central skin: nose, scuttle, pillars, roof and tail in one piece, without seams.
    left = np.stack([front_u, seam_x], axis=1)
    loop = np.concatenate([left, left[::-1] * [1, -1]])
    is_open = np.ones(len(loop), bool)
    is_open[len(left) - 1] = is_open[-1] = False
    # Below the windscreen a black scuttle holds the wipers.
    scuttle = mirrored(along(mark(0.852, 0.908), mark(0.775, 0.932), 0.03))
    panel(meshes, 'paint', outline=Outline(loop, is_open),
          holes=[bonnet, scuttle, windscreen, *lamps, grille, lid, *tail_lamps], **skin, **top)
    panel(meshes, 'paint', outline=bonnet, **lids, **top)
    panel(meshes, 'plastic', outline=scuttle, offset=-0.004, gap=0.001, **top)
    seal(meshes, top, windscreen, 0.016)
    panel(meshes, 'paint', outline=lid, holes=[rear_glass], **lids, **top)
    seal(meshes, top, rear_glass, 0.014)
    # The sticker keeps the proportions of the picture.
    middle = (rear_glass[:, 0].min() + rear_glass[:, 0].max()) / 2
    panel(meshes, 'sticker', outline=sticker.outline(middle, STICKER_SCALE), offset=-0.0025, gap=0, bevel=0, depth=0.0005,
          spacing=0.12, **top)
    build_lamps(meshes, body, top, lamps, grille, tail_lamps)

    # ---- Side: wing, door and the frame that goes from the sill to the roof.
    cut = 0.605
    seam_side = seam_p[:, 1:]
    split = int(np.argmin(np.where(front_u < screen_low + 0.1, np.abs(seam_side[:, 0] - cut - 0.02), 9)))
    sill = 0.232
    arch = lambda axle, a, b: [
        (axle + ARCH * math.cos(t), AXLE_HEIGHT + ARCH * math.sin(t)) for t in np.linspace(a, b, max(9, int(25 / Detail.scale)))
    ]
    foot = math.asin((sill - AXLE_HEIGHT) / ARCH)

    wing_seam = seam_side[: split + 1]
    wing = np.concatenate(
        [wing_seam, resample(np.array([wing_seam[-1], (cut, 0.86), (cut, sill), arch(FRONT, math.pi - foot, foot)[0]]), 0.07, False)[1:],
         arch(FRONT, math.pi - foot, foot)[1:],
         resample(np.array([arch(FRONT, math.pi - foot, foot)[-1], (1.655, sill)]), 0.07, False)[1:]]
    )
    open_wing = np.zeros(len(wing), bool)
    open_wing[: len(wing_seam) - 1] = True
    panel(left_side, 'paint', outline=Outline(wing, open_wing), **flank, **side)

    door = rounded(
        [(cut, 0.315, 0.008), (cut, 0.868, 0.02), (0.56, 0.925, 0.03), (0.055, 1.262, 0.10), (-0.30, 1.312, 0.5),
         (-0.575, 1.316, 0.035), (-0.625, 0.90, 0.05), (-0.63, 0.60, 0.05), (-0.60, 0.315, 0.05)]
    )
    # Fixed corner of the door window, where the mirror stands.
    corner = rounded([(0.505, 0.915, 0.01), (0.425, 0.975, 0.008), (0.425, 0.915, 0.008)], 0.02)
    frame_seam = seam_side[split:]
    # The frame follows the door from the bottom of the front edge, round the back, to the pillar.
    start = int(np.argmin(np.hypot(door[:, 0] - (cut - 0.05), door[:, 1] - 0.315)))
    end = int(np.argmin(np.hypot(door[:, 0] - 0.575, door[:, 1] - 0.905)))
    path = walk(door, start, end, avoid=(cut, 0.6))
    tail_bottom = (-1.66, sill)
    rear_arch = arch(REAR, math.pi - foot, foot)
    frame = np.concatenate(
        [frame_seam,
         resample(np.array([frame_seam[-1], tail_bottom, rear_arch[0]]), 0.07, False)[1:], rear_arch[1:],
         resample(np.array([rear_arch[-1], (cut, sill), (cut, 0.315 - 0.002), path[0]]), 0.07, False)[1:],
         path[1:],
         resample(np.array([path[-1], (cut, 0.868), frame_seam[0]]), 0.07, False)[1:-1]]
    )
    open_frame = np.zeros(len(frame), bool)
    open_frame[: len(frame_seam) - 1] = True
    panel(left_side, 'paint', outline=Outline(frame, open_frame), holes=[quarter], **flank, **side)
    panel(left_side, 'paint', outline=door, holes=[window, corner], **doors, **side)
    panel(left_side, 'plastic', outline=corner, offset=-0.003, gap=0.0005, **side)
    seal(left_side, side, window, 0.012)
    seal(left_side, side, quarter, 0.014)
    return body, dict(mark=mark, cut=cut, sill=sill, foot=foot, arch=arch)


def flank_points():
    """Places on the side that need triangles: the step at the waist and the flared arches."""
    along = np.linspace(-1.75, 1.75, int(44 / Detail.scale) + 1)
    waist = 0.80 + 0.02 * smoothstep(1.6, -1.6, along)
    result = [np.stack([along, waist + d], axis=1) for d in (-0.012, 0.0, 0.014)]
    angles = np.linspace(-0.3, math.pi + 0.3, int(33 / min(Detail.scale, 1.7)) + 1)
    for axle in (FRONT, REAR):
        for r in (0.405, 0.43, 0.45, 0.47, 0.50)[:: 1 if Detail.scale == 1 else 2]:
            ring = np.stack([axle + r * np.cos(angles), AXLE_HEIGHT + r * np.sin(angles)], axis=1)
            result.append(ring[ring[:, 1] < 0.78])
    return np.concatenate(result)


def walk(loop, start, end, avoid):
    """Part of a closed line between two indices that does not pass near a place."""
    n = len(loop)
    one = [loop[(start + i) % n] for i in range((end - start) % n + 1)]
    other = [loop[(start - i) % n] for i in range((start - end) % n + 1)]
    gap = lambda path: min(math.hypot(p[0] - avoid[0], p[1] - avoid[1]) for p in path)
    return np.array(max((one, other), key=gap))


def seal(meshes, domain, outline, width):
    """Glass with a black rubber frame, slightly below the paint."""
    ring = Outline(outline)
    panel(meshes, 'black', outline=ring, holes=[ring.inset(width)], offset=-0.002, gap=0.0005,
          bevel=0.002, **domain)
    panel(meshes, 'glass', outline=ring.inset(width), offset=-0.004, gap=-0.001, bevel=0,
          spacing=0.12, **domain)


def build_lamps(meshes, body, top, lamps, grille, tail_lamps):
    # Head lamps: black housing, two chrome bowls and a clear cover.
    for lamp in lamps:
        ring = Outline(lamp)
        middle = lamp.mean(axis=0)
        sign = np.sign(middle[1])
        panel(meshes, 'plastic', outline=ring, holes=[ring.inset(0.007)], offset=-0.001, gap=0.001,
              bevel=0.002, depth=0.05, **top)
        panel(meshes, 'lens', outline=ring.inset(0.007), offset=-0.003, gap=0, bevel=0, depth=0.004, **top)
        panel(meshes, 'black', outline=ring.inset(0.004), offset=-0.05, gap=0, bevel=0, depth=0.052, **top)
        for along, radius in ((-0.052, 0.062), (0.066, 0.046)):
            bowl(meshes, body, np.array([middle[0], middle[1] + sign * along]), radius)
    # Grille: recessed, with horizontal bars.
    ring = Outline(grille)
    panel(meshes, 'plastic', outline=ring, holes=[ring.inset(0.010)], offset=0.003, gap=0.001, depth=0.05, **top)
    panel(meshes, 'black', outline=ring.inset(0.008), offset=-0.04, gap=0, depth=0.041, bevel=0, **top)
    low, high = grille[:, 0].min() + 0.012, grille[:, 0].max() - 0.012
    for i in range(4):
        u = low + (i + 0.5) * (high - low) / 4
        bar = rounded([(u - 0.007, -0.376), (u + 0.007, -0.376), (u + 0.007, 0.376), (u - 0.007, 0.376)], 0.05)
        panel(meshes, 'plastic', outline=bar, offset=-0.006, gap=0, bevel=0, depth=0.03, **top)
    badge = rounded([(low + 0.045, -0.05, 0.012), (high - 0.045, -0.05, 0.012), (high - 0.045, 0.05, 0.012), (low + 0.045, 0.05, 0.012)], 0.02)
    panel(meshes, 'badge', outline=badge, offset=0.002, gap=0, depth=0.03, **top)
    # Tail lamps: indicator above, brake in the middle and reverse below.
    for lamp in tail_lamps:
        ring = Outline(lamp)
        u0, u1 = lamp[:, 0].min(), lamp[:, 0].max()
        x0, x1 = sorted((lamp[:, 1].min(), lamp[:, 1].max()))
        panel(meshes, 'plastic', outline=ring, offset=-0.004, gap=0.001, **top)
        s = 1 if x0 > 0 else -1
        a, b = (x0 + 0.030, x1 - 0.010) if s > 0 else (x0 + 0.010, x1 - 0.030)
        for t0, t1, material in ((0.03, 0.30, 'amber'), (0.32, 0.76, 'red'), (0.78, 0.97, 'reverse')):
            v0, v1 = u0 + t0 * (u1 - u0), u0 + t1 * (u1 - u0)
            part = rounded([(v0, a, 0.008), (v1, a, 0.008), (v1, b, 0.008), (v0, b, 0.008)], 0.02)
            panel(meshes, material, outline=part, offset=0.003, gap=0, bevel=0.004, depth=0.012, **top)


def bowl(meshes, body, place, radius):
    fine = Detail.scale == 1
    """Reflector of a head lamp, facing forwards."""
    middle = body.top(place[None], -0.012)[0]
    angles = np.linspace(0, 2 * np.pi, 21 if fine else 11)[:-1]
    rows = [(radius + 0.006, 0.0), (radius, 0.002), (radius * 0.97, -0.006), (radius * 0.7, -0.024), (radius * 0.3, -0.034), (0.0, -0.036)]
    revolve(meshes['metal'], middle, np.array([0, 1.0, 0]), rows, angles)
    if not fine:
        return
    bulb = [(0.012, -0.034), (0.012, -0.012), (0.008, -0.007), (0, -0.006)]
    revolve(meshes['lens'], middle, np.array([0, 1.0, 0]), bulb, angles[::2])


def revolve(mesh, center, axis, rows, angles, inward=False):
    """Surface of revolution. rows are (radius, distance along the axis), seen from the left of their path."""
    axis = unit(np.asarray(axis, float))
    first = unit(np.cross(axis, [0, 0, 1.0]) if abs(axis[2]) < 0.9 else np.array([1.0, 0, 0]))
    second = np.cross(axis, first)
    rows = np.asarray(rows, float)
    # A smooth normal for each part between rows keeps the edges crisp.
    n = len(angles)
    ring = np.cos(angles)[:, None] * first + np.sin(angles)[:, None] * second
    for (r0, d0), (r1, d1) in zip(rows[:-1], rows[1:]):
        slope = unit(np.array([d1 - d0, r0 - r1]) * (1 if not inward else -1))
        points = np.concatenate([center + ring * r0 + axis * d0, center + ring * r1 + axis * d1])
        normals = np.tile(ring * slope[0] + axis * slope[1], (2, 1))
        i = np.arange(n)
        j = (i + 1) % n
        mesh.add(points, normals, np.concatenate([np.stack([i, j, i + n], 1), np.stack([j, j + n, i + n], 1)]))


def box(mesh, center, size, axes=np.eye(3), bevel=0.004):
    """Box with narrow bevelled edges. axes are the directions of its three sides."""
    half = np.asarray(size, float) / 2
    b = min(bevel, *(half * 0.45))
    center, axes = np.asarray(center, float), np.asarray(axes, float)
    corners = []
    for s in np.stack(np.meshgrid(*[[-1, 1]] * 3, indexing='ij'), -1).reshape(-1, 3):
        for axis in range(3):
            p = s * (half - b)
            p[axis] = s[axis] * half[axis]
            n = np.zeros(3)
            n[axis] = s[axis]
            corners.append((p, n))
    points = np.array([center + p @ axes for p, _ in corners])
    normals = np.array([n @ axes for _, n in corners])
    index = lambda sx, sy, sz, axis: ((sx > 0) * 4 + (sy > 0) * 2 + (sz > 0)) * 3 + axis
    faces = []
    for axis in range(3):
        u, v = [a for a in range(3) if a != axis]
        for s in (-1, 1):
            def at(su, sv, which=axis):
                sign = [0, 0, 0]
                sign[axis], sign[u], sign[v] = s, su, sv
                return index(*sign, which)
            faces += [(at(-1, -1), at(1, -1), at(1, 1)), (at(-1, -1), at(1, 1), at(-1, 1))]
    for axis in range(3):
        u, v = [a for a in range(3) if a != axis]
        for su in (-1, 1):
            for sv in (-1, 1):
                def at(sa, which):
                    sign = [0, 0, 0]
                    sign[axis], sign[u], sign[v] = sa, su, sv
                    return index(*sign, which)
                faces += [(at(-1, u), at(1, u), at(1, v)), (at(-1, u), at(1, v), at(-1, v))]
    for s in np.stack(np.meshgrid(*[[-1, 1]] * 3, indexing='ij'), -1).reshape(-1, 3):
        faces.append(tuple(index(*s, axis) for axis in range(3)))
    mesh.add(points, normals, faces)


def block(mesh, center, size, axes):
    """Tread block: a box without bottom, narrower at the top."""
    a, b, c = np.asarray(size, float) / 2
    axes = np.asarray(axes, float)
    corners = np.array([(-1, -1), (1, -1), (1, 1), (-1, 1)])
    top = np.column_stack([corners * [a - 0.002, b - 0.002], np.full(4, c)])
    low = np.column_stack([corners * [a, b], np.full(4, -c)])
    mesh.add(center + top @ axes, np.tile(axes[2], (4, 1)), [(0, 1, 2), (0, 2, 3)])
    for i, n in enumerate(((0, -1, 0), (1, 0, 0), (0, 1, 0), (-1, 0, 0))):
        j = (i + 1) % 4
        side = np.stack([low[i], low[j], top[j], top[i]])
        mesh.add(center + side @ axes, np.tile(np.array(n, float) @ axes, (4, 1)), [(0, 1, 2), (0, 2, 3)])


def tube(mesh, path, radius, sides=10):
    """Round bar along a line of points."""
    path = np.asarray(path, float)
    tangent = unit(np.gradient(path, axis=0))
    up = np.array([0, 0, 1.0]) if abs(tangent[0][2]) < 0.9 else np.array([1.0, 0, 0])
    a = unit(np.cross(tangent, up))
    b = np.cross(tangent, a)
    angles = np.linspace(0, 2 * np.pi, sides + 1)[:-1]
    ring = np.cos(angles)[None, :, None] * a[:, None] + np.sin(angles)[None, :, None] * b[:, None]
    points = (path[:, None] + ring * radius).reshape(-1, 3)
    faces = []
    for i in range(len(path) - 1):
        for k in range(sides):
            p, q = i * sides + k, i * sides + (k + 1) % sides
            faces += [(p, q, p + sides), (q, q + sides, p + sides)]
    mesh.add(points, ring.reshape(-1, 3), faces)
    for end, sign in ((0, -1), (len(path) - 1, 1)):
        cap = np.concatenate([path[end][None], path[end] + ring[end] * radius])
        mesh.add(cap, np.tile(sign * tangent[end], (sides + 1, 1)),
                 [(0, k + 1, (k + 1) % sides + 1) for k in range(sides)])


def build_trim(meshes, body, info):
    """Bumpers, skirts, liners, floor and small parts, on the left side or on both."""
    mark = info['mark']

    # ---- Bumpers: the body surface pushed outwards, fading towards the arches.
    for front in (True, False):
        end = 1 if front else -1
        u0, u1 = sorted((mark(end * 1.69, 0.222), mark(end * (1.803 if front else 1.787), 0.505)))
        u = body.stations(u0, u1)
        # The rounded rims end on the corner: a point just past them keeps both halves together.
        u = np.unique([*u[(u > u0 + 0.02) & (u < u1 - 0.02)], u0, u0 + 0.013, u1 - 0.013, u1])
        offset = 0.048
        lift = lambda points, o, b=body: b.top(points, offset + o)
        x, p = body.seam(u, offset)
        left = np.stack([u, x], axis=1)
        top_row = resample(np.array([left[-1], left[-1] * [1, -1]]), 0.05, False)
        low_row = resample(np.array([left[0] * [1, -1], left[0]]), 0.05, False)
        loop = np.concatenate([left, top_row[1:], (left[::-1] * [1, -1])[1:], low_row[1:-1]])
        flags = np.zeros(len(loop), bool)
        flags[: len(left) - 1] = True
        k = len(left) - 1 + len(top_row) - 1
        flags[k : k + len(left) - 1] = True
        m = lambda z: mark(end * 1.79, z)
        if front:
            intake = rounded([(m(0.325), -0.36, 0.03), (m(0.425), -0.40, 0.02), (m(0.425), 0.40, 0.02), (m(0.325), 0.36, 0.03)])
            fogs = [rounded([(m(0.335), s * 0.475, 0.02), (m(0.425), s * 0.465, 0.02), (m(0.425), s * 0.62, 0.02), (m(0.335), s * 0.60, 0.02)], 0.02) for s in (1, -1)]
            holes = [intake, *fogs]
        else:
            holes = [rounded([(m(0.335), -0.17, 0.012), (m(0.45), -0.17, 0.012), (m(0.45), 0.17, 0.012), (m(0.335), 0.17, 0.012)], 0.03)]
        panel(meshes, 'plastic', lift, body.gradient, Outline(loop, flags), holes=holes, bevel=0.008, depth=0.05, points=body.rows(u0, u1))
        for hole in holes:
            panel(meshes, 'black', lift, body.gradient, Outline(hole).inset(-0.004), offset=-0.045, gap=0, bevel=0, depth=0.046)
        if front:
            for i in range(3):
                h = 0.345 + 0.029 * i
                a, b = m(h), m(h + 0.009)
                bar = rounded([(a, -0.385), (b, -0.385), (b, 0.385), (a, 0.385)], 0.06)
                panel(meshes, 'plastic', lift, body.gradient, bar, offset=-0.014, gap=0, bevel=0, depth=0.03)
            for s in (1, -1):
                place = np.array([m(0.38), s * 0.54])
                middle = body.top(place[None], offset - 0.012)[0]
                angles = np.linspace(0, 2 * np.pi, 21)[:-1]
                revolve(meshes['plastic'], middle, [0, 1.0, 0], [(0.043, -0.03), (0.043, 0.004), (0.038, 0.006), (0.036, 0.0)], angles)
                revolve(meshes['lens'], middle, [0, 1.0, 0], [(0.037, 0.001), (0.02, 0.005), (0, 0.006)], angles)
        else:
            # Number plate with the name of the car instead of a real number.
            plate = rounded([(m(0.345), -0.155, 0.006), (m(0.44), -0.155, 0.006), (m(0.44), 0.155, 0.006), (m(0.345), 0.155, 0.006)], 0.04)
            panel(meshes, 'plate', lift, body.gradient, plate, offset=-0.03, gap=0, depth=0.012)

        # Continuation of the bumper on the side, as far as the arch.
        wrap = lambda points, o, b=body, off=offset, e=end: side_offset(b, points, off, o, e)
        seam_side = p[:, 1:]
        axle = FRONT if front else REAR
        radius = ARCH + 0.004
        t0 = math.asin((seam_side[:, 1].min() - AXLE_HEIGHT) / radius)
        t1 = math.asin((seam_side[:, 1].max() - AXLE_HEIGHT) / radius)
        curve = np.array([(axle + end * radius * math.cos(t), AXLE_HEIGHT + radius * math.sin(t)) for t in np.linspace(t1, t0, 14)])
        chain = seam_side if seam_side[0, 1] < seam_side[-1, 1] else seam_side[::-1]
        outline = np.concatenate([chain, resample(np.array([chain[-1], curve[0]]), 0.07, False)[1:], curve[1:],
                                  resample(np.array([curve[-1], chain[0]]), 0.07, False)[1:-1]])
        flags = np.zeros(len(outline), bool)
        flags[: len(chain) - 1] = True
        places = np.stack(np.meshgrid(end * np.arange(1.52, 1.84, 0.035), np.arange(0.22, 0.52, 0.035)), -1).reshape(-1, 2)
        for sign in (1, -1):
            panel(meshes, 'plastic', mirror_lift(wrap, sign), mirror_normal(body.gradient, sign), Outline(outline, flags), bevel=0.008, depth=0.03,
                  points=places)

    for sign in (1, -1):
        lift = mirror_lift(body.side, sign)
        normal = mirror_normal(body.gradient, sign)
        # Skirt between the arches.
        a, b = REAR + ARCH + 0.004, FRONT - ARCH - 0.004
        places = np.stack(np.meshgrid(np.linspace(a, b, 40), [0.245, 0.26, 0.275]), -1).reshape(-1, 2)
        skirt = rounded([(a, 0.228, 0.01), (b, 0.228, 0.01), (b - 0.02, 0.292, 0.012), (a + 0.02, 0.292, 0.012)])
        panel(meshes, 'plastic', lift, normal, skirt, offset=0.016, gap=0, bevel=0.006, depth=0.03, points=places)
        # Rubbing strip on door, wing and quarter, broken at the door gaps.
        for l0, l1 in ((0.612, 0.70), (-0.617, 0.598), (-0.70, -0.636)):
            strip_ = rounded([(l0, 0.485, 0.004), (l1, 0.485, 0.004), (l1, 0.525, 0.004), (l0, 0.525, 0.004)], 0.06)
            panel(meshes, 'plastic', lift, normal, strip_, offset=0.010, gap=0, bevel=0.005, depth=0.014)
        # Door handle in its recess, side indicator and fuel cap.
        handle = rounded([(-0.555, 0.725, 0.012), (-0.405, 0.725, 0.012), (-0.405, 0.768, 0.012), (-0.555, 0.768, 0.012)], 0.03)
        panel(meshes, 'black', lift, normal, handle, offset=0.002, gap=0, bevel=0.002, depth=0.01)
        pull = rounded([(-0.545, 0.742, 0.008), (-0.42, 0.742, 0.008), (-0.42, 0.763, 0.008), (-0.545, 0.763, 0.008)], 0.03)
        panel(meshes, 'plastic', lift, normal, pull, offset=0.016, gap=0, bevel=0.005, depth=0.02)
        blinker = rounded([(0.70, 0.60, 0.008), (0.765, 0.60, 0.008), (0.765, 0.63, 0.008), (0.70, 0.63, 0.008)], 0.02)
        panel(meshes, 'amber', lift, normal, blinker, offset=0.007, gap=0, bevel=0.004, depth=0.01)
        if sign < 0:
            t = np.linspace(0, 2 * np.pi, 33)[:-1]
            cap = np.stack([-1.33 + 0.062 * np.cos(t), 0.755 + 0.045 * np.sin(t)], axis=1)
            panel(meshes, 'paint', lift, normal, cap, offset=0.0015, gap=0, bevel=0.0015, depth=0.004)
        for axle in (FRONT, REAR):
            liner(meshes, body, axle, sign)
        mirror(meshes, sign)
        mudflaps(meshes, sign)

    floor(meshes)
    details(meshes, body, mark)


def side_offset(body, points, offset, extra, end):
    """The bumper gets thinner from the corner of the car to the arch."""
    fade = smoothstep(1.45, 1.60, np.abs(points[:, 0]))
    thin = body.side(points, 0.016 + extra)
    full = body.side(points, offset + extra)
    return thin + (full - thin) * fade[:, None]


def mirror_lift(lift, sign):
    return lambda points, offset: lift(points, offset) * [sign, 1, 1]


def mirror_normal(normal, sign):
    return lambda p: normal(p * [sign, 1, 1]) * [sign, 1, 1]


def liner(meshes, body, axle, sign, arch=ARCH, height=AXLE_HEIGHT, low=0.215, inside=0.45):
    """Dark tunnel behind the wheel, closed on the inside."""
    angles = np.linspace(-0.25, math.pi + 0.25, 30)
    ring = np.stack([axle + (arch + 0.001) * np.cos(angles), height + (arch + 0.001) * np.sin(angles)], axis=1)
    ring[:, 1] = np.maximum(ring[:, 1], low)
    outer = body.side(ring, -0.012) * [sign, 1, 1]
    inner = outer.copy()
    inner[:, 0] = sign * inside
    toward = unit(np.stack([np.zeros(30), axle - ring[:, 0], height - ring[:, 1]], axis=1))
    i = np.arange(29)
    faces = np.concatenate([np.stack([i, i + 1, i + 30], 1), np.stack([i + 1, i + 31, i + 30], 1)])
    meshes['black'].add(np.concatenate([outer, inner]), np.tile(toward, (2, 1)), faces)
    middle = np.array([[sign * inside, axle, height]])
    meshes['black'].add(np.concatenate([inner, middle]), np.tile([sign, 0, 0], (31, 1)), np.stack([i, i + 1, np.full(29, 30)], 1))


def floor(meshes):
    z = 0.212
    def slab(x0, x1, l0, l1):
        p = [(x0, l0, z), (x1, l0, z), (x1, l1, z), (x0, l1, z)]
        meshes['black'].add(p, np.tile([0, 0, -1.0], (4, 1)), [(0, 1, 2), (0, 2, 3)])
    slab(-0.46, 0.46, -1.68, 1.66)
    for s in (1, -1):
        slab(s * 0.46, s * 0.73, REAR + ARCH - 0.02, FRONT - ARCH + 0.02)
        slab(s * 0.46, s * 0.66, FRONT + ARCH - 0.02, 1.62)
        slab(s * 0.46, s * 0.70, -1.65, REAR - ARCH + 0.02)


def mirror(meshes, sign, place=(0.885, 0.462, 0.985), shell='plastic'):
    """Door mirror: a rounded shell on a short foot."""
    center = np.array([sign * place[0], *place[1:]])
    count, rings = (20, 6) if Detail.scale == 1 else (10, 3)
    t = np.linspace(0, 2 * np.pi, count + 1)[:-1]
    square = lambda c: np.sign(c) * np.abs(c) ** 0.55
    cx, cz = square(np.cos(t)) * 0.088, square(np.sin(t)) * 0.056
    points, normals = [], []
    for k in range(rings):
        a = k / (rings - 1) * np.pi / 2
        scale, depth = abs(math.cos(a)) ** 0.6 if k < rings - 1 else 0.0, 0.085 * math.sin(a)
        points.append(np.stack([cx * scale, np.full(count, depth), cz * scale], axis=1))
        n = np.stack([np.cos(t) * math.cos(a) / 0.088, np.full(count, math.sin(a) / 0.075 + 1e-6), np.sin(t) * math.cos(a) / 0.056], axis=1)
        normals.append(unit(n))
    faces = []
    for k in range(rings - 1):
        for i in range(count):
            p, q = k * count + i, k * count + (i + 1) % count
            faces += [(p, q, p + count), (q, q + count, p + count)]
    meshes[shell].add(np.concatenate(points) + center, np.concatenate(normals), faces)
    back = lambda s, d: np.stack([cx * s, np.full(count, d), cz * s], axis=1) + center
    ring = [back(1.0, 0), back(0.93, -0.004), back(0.90, 0.004)]
    i = np.arange(count)
    j = (i + 1) % count
    quads = np.concatenate([np.stack([i, j, i + count], 1), np.stack([j, j + count, i + count], 1)])
    down = np.tile([0, -1.0, 0], (count, 1))
    for a, b in zip(ring[:-1], ring[1:]):
        meshes['plastic'].add(np.concatenate([a, b]), np.concatenate([down, down]), quads)
    meshes['metal'].add(np.concatenate([ring[2], [center + [0, 0.004, 0]]]), np.tile([0, -1.0, 0], (count + 1, 1)), np.stack([i, j, np.full(count, count)], 1))
    foot = [center + [-sign * 0.143, 0, -0.05], center + [-sign * 0.095, 0.008, -0.037], center + [-sign * 0.045, 0.016, -0.019]]
    tube(meshes['plastic'], foot, 0.017)


def mudflaps(meshes, sign):
    for axle in (FRONT, REAR):
        box(meshes['rubber'], [sign * 0.69, axle - ARCH - 0.012, 0.225], [0.17, 0.007, 0.25],
            axes=[[1, 0, 0], [0, 1, 0.06], [0, -0.06, 1]], bevel=0.002)


def details(meshes, body, mark):
    light = Detail.scale > 1
    # Wipers.
    for x0, x1 in () if light else ((0.42, -0.10), (-0.10, -0.60)):
        blade = np.stack([np.full(12, mark(0.735, 0.957)), np.linspace(x0, x1, 12)], axis=1)
        blade[:, 0] += np.linspace(0.0, 0.05, 12)
        tube(meshes['black'], body.top(blade, 0.008), 0.006, 6)
        arm = np.array([[mark(0.80, 0.915), x0 - 0.02], [mark(0.75, 0.948), (x0 + x1) / 2 + 0.05], [mark(0.73, 0.96) + 0.02, (x0 + x1) / 2]])
        tube(meshes['black'], body.top(arm, 0.016), 0.007, 6)
    # Roof vent that feeds the cabin on dusty stages.
    vent_u0, vent_u1 = mark(-0.12, 1.385), mark(-0.42, 1.408)
    base = rounded([(vent_u0, -0.13, 0.03), (vent_u1, -0.11, 0.04), (vent_u1, 0.11, 0.04), (vent_u0, 0.13, 0.03)])
    rise = lambda points, o: body.top(points, o + 0.042 * smoothstep(vent_u1 + 0.02, vent_u0 + 0.04, points[:, 0]) + 0.004)
    panel(meshes, 'plastic', rise, body.gradient, base, gap=0, bevel=0.008, depth=0.055)
    mouth = rounded([(-0.105, 1.404, 0.006), (0.105, 1.404, 0.006), (0.105, 1.428, 0.006), (-0.105, 1.428, 0.006)], 0.05)
    front_l = float(body.top(np.array([[vent_u0, 0.0]]), 0.03)[0, 1])
    flat = lambda points, o: np.stack([points[:, 0], np.full(len(points), front_l + 0.002 + o), points[:, 1]], axis=1)
    panel(meshes, 'black', flat, lambda p: np.tile([0, 1.0, 0], (len(p), 1)), mouth, gap=0, bevel=0.001, depth=0.003)
    if light:
        return
    # Aerial.
    foot = body.top(np.array([[mark(-1.20, 1.375), 0.0]]), 0.0)[0]
    tube(meshes['black'], [foot, foot + [0, -0.02, 0.03]], 0.012, 8)
    tube(meshes['black'], [foot + [0, -0.015, 0.02], foot + [0, -0.14, 0.24]], 0.0025, 5)
    # Bonnet pins.
    for s in (1, -1):
        pin = body.top(np.array([[mark(1.64, 0.77), s * 0.47]]), 0.0)[0]
        n = body.gradient(pin[None])[0]
        revolve(meshes['metal'], pin, n, [(0.021, 0.0), (0.021, 0.003), (0.008, 0.004), (0.008, 0.010), (0, 0.011)], np.linspace(0, 2 * np.pi, 17)[:-1])
    # Tow hooks.
    for l, s in ((1.835, 1), (-1.825, -1)):
        t = np.linspace(0, 2 * np.pi, 18)
        loop = np.stack([np.full(18, s * 0.30), l + 0.03 * np.cos(t), 0.29 + 0.03 * np.sin(t)], axis=1)
        tube(meshes['caliper'], loop, 0.007, 6)
    # Guard under the engine.
    guard = np.array([(1.76, 0.262), (1.66, 0.198), (1.30, 0.178), (0.78, 0.186)])
    w = 0.40
    for (l0, z0), (l1, z1) in zip(guard[:-1], guard[1:]):
        n = unit(np.array([0, z0 - z1, -(l0 - l1)]) * [1, 1, 1])
        meshes['metal'].add([(-w, l0, z0), (w, l0, z0), (w, l1, z1), (-w, l1, z1)], np.tile(n, (4, 1)), [(0, 1, 2), (0, 2, 3)])
    # Exhaust.
    pipe = np.array([(-0.42, -1.30, 0.245), (-0.42, -1.60, 0.245), (-0.42, -1.84, 0.238)])
    tube(meshes['metal'], pipe, 0.024, 14)
    revolve(meshes['black'], pipe[-1] + [0, -0.001, 0], [0, -1.0, 0], [(0.019, 0.001), (0, 0.001)], np.linspace(0, 2 * np.pi, 15)[:-1])


def build_wheel(meshes):
    """Wheel centred on the origin, with the outer face towards +x."""
    axis = np.array([1.0, 0, 0])
    origin = np.zeros(3)
    light = Detail.scale > 1
    angles = np.linspace(0, 2 * np.pi, 21 if light else 33)[:-1]
    rim_radius = 0.193
    tread = 0.304 if light else 0.292
    # Carcass, with the tread blocks standing on it.
    tyre = [(rim_radius, -0.078), (0.205, -0.090), (0.245, -0.093), (0.278, -0.086), (tread, -0.072), (tread, 0.072), (0.278, 0.086), (0.245, 0.093), (0.205, 0.090), (rim_radius, 0.078)]
    revolve(meshes['rubber'], origin, axis, tyre, angles)
    pitches = 0 if light else 26
    for k in range(pitches):
        for row, (x, width, shift, skew) in enumerate(((-0.066, 0.034, 0.0, 0.0), (-0.022, 0.036, 0.5, 0.35), (0.022, 0.036, 0.0, -0.35), (0.066, 0.034, 0.5, 0.0))):
            a = (k + shift) * 2 * np.pi / pitches
            radial = np.array([0, math.cos(a), math.sin(a)])
            around = np.array([0, -math.sin(a), math.cos(a)])
            lean = unit(around + skew * axis)
            across = unit(axis - skew * around)
            outer = row in (0, 3)
            lift_radius = 0.2955 if not outer else 0.293
            block(meshes['rubber'], radial * lift_radius, [width, 0.042 if not outer else 0.036, 0.019], [across, lean, radial])
    # Raised ring on the side wall.
    revolve(meshes['rubber'], origin, axis, [(0.228, 0.0925), (0.232, 0.0955), (0.244, 0.0955), (0.248, 0.0925)], angles)

    # Rim: barrel, lip and a face with eight windows.
    revolve(meshes['rim'], origin, axis, [(0.186, -0.080), (0.176, -0.070), (0.168, -0.05), (0.168, 0.050), (0.180, 0.066), (0.186, 0.080)], angles, inward=True)
    revolve(meshes['rim'], origin, axis, [(0.202, 0.080), (0.202, 0.086), (0.196, 0.0875), (0.187, 0.084), (0.182, 0.070)], angles)
    revolve(meshes['rim'], origin, -axis, [(0.202, 0.080), (0.200, 0.087), (0.186, 0.080)], angles)

    def dish(r):
        return 0.046 + 0.018 * smoothstep(0.17, 0.075, r) + 0.020 * smoothstep(0.155, 0.183, r) - 0.006 * smoothstep(0.045, 0.03, r)

    def lift(points, offset):
        r = np.hypot(points[:, 0], points[:, 1])
        return np.stack([dish(r) + offset, points[:, 0], points[:, 1]], axis=1)

    def normal(p):
        r = np.maximum(np.hypot(p[:, 1], p[:, 2]), 1e-6)
        slope = (dish(r + 1e-3) - dish(r - 1e-3)) / 2e-3
        return unit(np.stack([np.ones(len(p)), -slope * p[:, 1] / r, -slope * p[:, 2] / r], axis=1))

    circle = lambda radius, n: np.stack([radius * np.cos(np.linspace(0, 2 * np.pi, n + 1)[:-1]), radius * np.sin(np.linspace(0, 2 * np.pi, n + 1)[:-1])], axis=1)
    holes = []
    for k in range(8):
        a = k * np.pi / 4
        turn = np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]])
        window = np.array([(0.092, -0.017), (0.152, -0.036), (0.158, 0.0), (0.152, 0.036), (0.092, 0.017)])
        radii = [0.012, 0.014, 0.2, 0.014, 0.012]
        placed = window @ turn
        holes.append(rounded([(*p, r) for p, r in zip(placed, radii)], 0.04))
    panel(meshes, 'rim', lift, normal, circle(0.184, 20 if light else 28), holes=holes, gap=0, bevel=0.003, depth=0.016, spacing=0.045)
    if light:
        return
    # Hub cap and nuts.
    revolve(meshes['plastic'], origin, axis, [(0.031, 0.05), (0.031, 0.068), (0.026, 0.073), (0, 0.075)], angles[::3])
    for k in range(4):
        a = (k + 0.5) * np.pi / 2
        place = np.array([0, 0.052 * math.cos(a), 0.052 * math.sin(a)])
        revolve(meshes['metal'], place, axis, [(0.0105, 0.058), (0.0105, 0.077), (0.008, 0.080), (0, 0.080)], np.linspace(0, 2 * np.pi, 7)[:-1])


def build_far_wheel(meshes):
    """Wheel for a car that is only a few pixels high."""
    angles = np.linspace(0, 2 * np.pi, 13)[:-1]
    axis, origin = np.array([1.0, 0, 0]), np.zeros(3)
    revolve(meshes['rubber'], origin, axis, [(0, -0.09), (0.25, -0.09), (0.305, -0.06), (0.305, 0.06), (0.25, 0.09), (0.19, 0.09)], angles)
    revolve(meshes['rim'], origin, axis, [(0.19, 0.09), (0, 0.055)], angles)


def build_hub(meshes, front, scale=1.0):
    """Disc and caliper around the centre of a left wheel. They steer, but do not spin."""
    angles = np.linspace(0, 2 * np.pi, 33)[:-1]
    radius = (0.128 if front else 0.115) * scale
    for s in (1, -1):
        rows = [(radius, 0.0), (radius, 0.009), (0.06, 0.009), (0.058, 0.03 if s > 0 else 0.009), (0, 0.03 if s > 0 else 0.009)]
        revolve(meshes['metal'], np.array([-0.004, 0, 0]), np.array([s, 0, 0.0]), rows, angles)
    box(meshes['caliper'], [-0.004, (-0.095 if front else 0.09) * scale, 0.045 * scale], [0.056, 0.055, 0.105], bevel=0.008)


# Links between the hub and the chassis: attachment to each, for a left wheel at rest.
LINKS = {
    'spring': ((-0.13, 0.0, 0.0), (-0.19, 0.0, 0.40)),
    'arm': ((-0.09, 0.0, -0.10), (-0.42, 0.0, -0.06)),
    'shaft': ((-0.05, 0.0, 0.0), (-0.55, 0.0, 0.0)),
}


def build_link(meshes, name):
    """Part of the suspension, from its chassis end at the origin to the hub at z = -length."""
    hub, chassis = (np.array(p) for p in LINKS[name])
    length = float(np.linalg.norm(hub - chassis))
    end = np.array([0, 0, -length])
    if name == 'spring':
        tube(meshes['black'], [[0, 0, 0], end], 0.022, 8)
        t = np.linspace(0, 1, 44)
        turn = t * 2 * np.pi * 6
        coil = np.stack([0.052 * np.cos(turn), 0.052 * np.sin(turn), -length * (0.05 + 0.6 * t)], axis=1)
        tube(meshes['caliper'], coil, 0.0065, 4)
    elif name == 'arm':
        for shift in (0.14, -0.14):
            tube(meshes['black'], [[0, shift, 0], end], 0.016, 6)
    else:
        tube(meshes['metal'], [[0, 0, 0], end], 0.014, 6)


PARTS = ('center', 'left', 'trim', 'inside', 'wheel')
MOVING = ('hub_front', 'hub_rear', *LINKS)


def build(level):
    """Meshes of the car by part. Level 0 is complete; level 1 is for the distance."""
    Detail.scale = 1.0 if level == 0 else 3.0
    names = (*PARTS, *MOVING) if level == 0 else [p for p in PARTS if p != 'inside']
    parts = {name: {m: Mesh() for m in MATERIALS} for name in names}
    body, info = build_body_parts(parts['center'], parts['left'])
    build_trim(parts['trim'], body, info)
    build_wheel(parts['wheel'])
    if level == 0:
        build_hub(parts['hub_front'], True)
        build_hub(parts['hub_rear'], False)
        for name in LINKS:
            build_link(parts[name], name)
    return body, parts
