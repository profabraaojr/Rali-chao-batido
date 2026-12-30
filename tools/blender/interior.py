"""Inside of the Tiziu: a light version, seen through the windows, and the cabin of the driver."""

import math

import numpy as np

from surface import Detail, Outline, panel, resample, rounded, unit
from tiziu import AXLE_HEIGHT, REAR, box, revolve, window_outlines, tube

DRIVER = 0.36  # distance from the middle of the car to the middle of each seat
FLOOR = 0.245
SKIN = -0.03  # inner skin, below the paint
HOOP = -0.665  # main hoop of the cage
WALL = 0.72  # firewall; ahead of it the wings leave no room
TAIL = -1.60  # end of the floor, ahead of the bumper
WELL = 0.52  # radius of the covers of the rear wheels, clear of the flares

# Parts that turn: centre and tilt, in radians, of the plane that faces the driver.
WHEEL = ((DRIVER, 0.20, 0.862), math.radians(24))
DIALS = {'rpm': (DRIVER + 0.066, 0.425, 0.90), 'speed': (DRIVER - 0.066, 0.425, 0.90)}
DIAL_TILT = math.radians(18)
DIAL_RADIUS = 0.058


def loft(mesh, grid, toward=None, away=None):
    """Smooth surface through rows of points, facing a place or turned away from it."""
    grid = np.asarray(grid, float)
    a, b = np.gradient(grid, axis=0), np.gradient(grid, axis=1)
    normals = unit(np.cross(a, b))
    place = np.asarray(toward if toward is not None else away, float)
    facing = np.sum((place - grid) * normals)
    if (facing < 0) == (toward is not None):
        normals = -normals
    m, n = grid.shape[:2]
    i = (np.arange(m - 1)[:, None] * n + np.arange(n - 1)).ravel()
    faces = np.concatenate([np.stack([i, i + 1, i + n], 1), np.stack([i + 1, i + n + 1, i + n], 1)])
    mesh.add(grid.reshape(-1, 3), normals.reshape(-1, 3), faces)


def sheet(mesh, corners, normal):
    mesh.add(corners, np.tile(np.array(normal, float), (4, 1)), [(0, 1, 2), (0, 2, 3)])


def extrude(mesh, profile, x0, x1, ends=(True, True)):
    """Solid with the same section (l, z) from x0 to x1, with flat facets and ends closed on request."""
    profile = np.asarray(profile, float)
    middle = profile.mean(axis=0)
    for p, q in zip(profile, np.roll(profile, -1, axis=0)):
        n = unit(np.array([q[1] - p[1], p[0] - q[0]]))
        if n @ (p - middle) < 0:
            n = -n
        sheet(mesh, [(x0, *p), (x1, *p), (x1, *q), (x0, *q)], (0, *n))
    k = len(profile)
    for x, sign, closed in ((x0, -1, ends[0]), (x1, 1, ends[1])):
        if not closed:
            continue
        points = np.column_stack([np.full(k + 1, x), np.vstack([profile, middle])])
        mesh.add(points, np.tile([sign, 0, 0.0], (k + 1, 1)), [(i, (i + 1) % k, k) for i in range(k)])


def skins(meshes, body, openings, wall_points, u0, u1, rim=0.024):
    """Inner face of roof, pillars, doors and tail, with openings for the windows."""
    inward = lambda p: -body.gradient(p)
    u = body.stations(u0, u1, step=0.08)
    x, p = body.seam(u, SKIN)
    left = np.stack([u, x], axis=1)
    loop = resample(np.concatenate([left, left[::-1] * [1, -1]]), 0.12)
    screen, rear, window, quarter = openings
    lift = lambda points, offset: body.top(points, SKIN + offset)
    look = dict(gap=0, bevel=0, depth=-rim)
    panel(meshes, 'lining', lift, inward, loop, holes=[screen, rear], points=body.rows(u0, u1), **look)

    wall = np.concatenate([p[:, 1:], wall_points])
    for sign in (1, -1):
        flip = np.array([sign, 1, 1])
        lift = lambda points, offset, f=flip: body.side(points, SKIN + offset) * f
        turn = lambda q, f=flip: -body.gradient(q * f) * f
        panel(meshes, 'lining', lift, turn, resample(wall, 0.12), holes=[window, quarter], **look)


def tiziu_skins(meshes, body):
    t = np.linspace(math.pi - 0.75, -0.1, 11)
    arch = np.stack([np.maximum(TAIL, REAR + WELL * np.cos(t)), np.maximum(FLOOR, AXLE_HEIGHT + WELL * np.sin(t))], axis=1)
    wall = np.concatenate([[(TAIL, FLOOR)], arch[1:], [(WALL, FLOOR)]])
    skins(meshes, body, window_outlines(body), wall, body.mark(0.80, 0.915), body.mark(-1.73, 0.42))


def shell(meshes, body):
    """Floor, tunnel, firewall and the covers of the rear wheels."""
    dark = meshes['carpet']
    # Narrower behind, where the body closes in on the bumper.
    for w, l0, l1 in ((0.74, REAR + WELL, WALL), (0.60, TAIL, REAR + WELL)):
        sheet(dark, [(-w, l0, FLOOR), (w, l0, FLOOR), (w, l1, FLOOR), (-w, l1, FLOOR)], (0, 0, 1))
    sheet(dark, [(-0.74, WALL, FLOOR), (0.74, WALL, FLOOR), (0.74, WALL, 0.88), (-0.74, WALL, 0.88)], (0, -1, 0))
    extrude(dark, rounded([(-0.95, FLOOR), (WALL, FLOOR), (WALL, 0.41), (0.55, 0.40), (0.1, 0.345), (-0.95, 0.33)], 1), -0.095, 0.095)
    r = WELL
    angles = np.linspace(0.0, math.pi, 9)
    arch = [(max(TAIL, REAR + r * math.cos(a)), max(FLOOR, AXLE_HEIGHT + r * math.sin(a))) for a in angles]
    for s in (1, -1):
        # Open on the side of the wheel.
        extrude(meshes['lining'], arch, *sorted((s * 0.43, s * 0.76)), ends=(s > 0, s < 0))


def cage(meshes, body, sides):
    """Welded tubes: two hoops along the pillars, a main hoop, stays and door bars."""
    look, r = meshes['cage'], 0.019
    u = np.linspace(body.mark(0.70, 0.98), body.mark(-0.55, 1.41), 12)
    _, along = body.seam(u, -0.062)
    top = np.array([0.50, HOOP, 1.318])
    for s in (1, -1):
        f = np.array([s, 1, 1])
        front = np.concatenate([[(0.665, 0.70, FLOOR), (0.672, 0.70, 0.80)], along[1:]])
        tube(look, front * f, r, sides)
        tube(look, np.array([(0.655, HOOP, FLOOR), (0.655, HOOP, 0.80), (0.60, HOOP, 1.10), (0.555, HOOP, 1.27), top]) * f, r, sides)
        tube(look, np.array([(0.53, HOOP, 1.28), (0.47, -1.22, 0.70)]) * f, r, sides)
        tube(look, np.array([(0.672, 0.68, 0.62), (0.668, HOOP, 0.34)]) * f, r, sides)
        tube(look, np.array([(0.672, 0.68, 0.34), (0.668, HOOP, 0.62)]) * f, r, sides)
    tube(look, [top, top * [-1, 1, 1]], r, sides)
    tube(look, [(0.555, HOOP, 1.26), (-0.65, HOOP, 0.36)], r, sides)
    tube(look, [(0.655, HOOP, 0.74), (-0.655, HOOP, 0.74)], r, sides)


def seat(meshes, x, fine):
    """Racing seat: one shell with raised sides, padding on the front and belts."""
    # Along the seat: place (l, z), half width, height of the sides.
    line = np.array([
        (-0.02, 0.395, 0.215, 0.030), (-0.10, 0.400, 0.225, 0.075), (-0.26, 0.365, 0.225, 0.110),
        (-0.40, 0.350, 0.215, 0.115), (-0.475, 0.400, 0.210, 0.110), (-0.510, 0.520, 0.215, 0.095),
        (-0.535, 0.700, 0.235, 0.110), (-0.560, 0.880, 0.245, 0.120), (-0.580, 0.985, 0.215, 0.070),
        (-0.590, 1.045, 0.150, 0.055), (-0.602, 1.130, 0.140, 0.075), (-0.610, 1.185, 0.120, 0.050),
    ])
    if not fine:
        line = line[[0, 2, 4, 7, 9, 11]]
    across = np.linspace(-1, 1, 13 if fine else 7)
    tangent = unit(np.gradient(line[:, :2], axis=0))
    normal = np.stack([-tangent[:, 1], tangent[:, 0]], axis=1)  # towards the driver
    normal *= np.sign(normal @ np.array([0.6, 0.8]))[:, None]

    def surface(shift):
        rise = line[:, 3:4] * np.abs(across) ** 4 + shift
        side = line[:, 2:3] * across * (1 - 0.10 * across**2) * (1 + (0.04 if shift < 0 else 0))
        l = line[:, 0:1] + normal[:, 0:1] * rise
        z = line[:, 1:2] + normal[:, 1:2] * rise
        return np.stack([x + side, l, z], axis=2)

    front, back = surface(0.0), surface(-0.035)
    middle = np.array([x, 0.1, 0.95])
    loft(meshes['cloth'], front, toward=middle)
    loft(meshes['plastic'], back, away=middle)
    for a, b in ((front[:, 0], back[:, 0]), (front[:, -1], back[:, -1]), (front[0], back[0]), (front[-1], back[-1])):
        loft(meshes['plastic'], np.stack([a, b]), away=[x, -0.38, 0.62])
    for s in (1, -1):
        box(meshes['black'], [x + s * 0.19, -0.27, 0.285], [0.03, 0.40, 0.09])
    if not fine:
        return
    # Belts: shoulders, waist and buckle.
    def strap(path, width, wide=(1, 0, 0)):
        path, w = np.asarray(path, float), np.asarray(wide, float) * width / 2
        loft(meshes['belt'], np.stack([path - w, path + w], axis=1), toward=[x, 0.3, 1.0])
    for s in (1, -1):
        strap([(x + s * 0.075, -0.60, 0.99), (x + s * 0.078, -0.545, 0.97), (x + s * 0.08, -0.515, 0.80), (x + s * 0.07, -0.49, 0.62), (x + s * 0.03, -0.43, 0.47)], 0.048)
        strap([(x + s * 0.03, -0.42, 0.46), (x + s * 0.11, -0.41, 0.435), (x + s * 0.185, -0.43, 0.47)], 0.045, (0, 0.5, 0.86))
    box(meshes['metal'], [x, -0.415, 0.47], [0.07, 0.02, 0.06], bevel=0.008)


def dashboard(meshes, fine):
    top = rounded([(0.83, 0.86), (0.80, 0.905, 0.02), (0.50, 0.868, 0.05), (0.375, 0.822, 0.03), (0.365, 0.75, 0.03),
                   (0.43, 0.60, 0.04), (0.60, 0.56, 0.03), (0.83, 0.60)], 1)
    extrude(meshes['plastic'], top, -0.70, 0.70)
    # Cover over the dials: an arch, open towards the driver.
    t = np.linspace(-0.12 * math.pi, 1.12 * math.pi, 19 if fine else 7)
    c = lambda r, l: np.stack([DRIVER + 1.52 * r * np.cos(t), np.full(len(t), l), 0.889 + r * np.sin(t) * 0.86], axis=1)
    middle = [DRIVER, 0.42, 0.88]
    loft(meshes['black'], [c(0.095, 0.345), c(0.098, 0.40), c(0.098, 0.52), c(0.02, 0.56)], away=middle)
    loft(meshes['black'], [c(0.087, 0.347), c(0.087, 0.47)], toward=middle)
    loft(meshes['black'], [c(0.095, 0.345), c(0.087, 0.347)], toward=[DRIVER, -0.5, 0.95])


def light_wheel(meshes):
    (x, l, z), tilt = WHEEL
    t = np.linspace(0, 2 * np.pi, 13)
    ring = np.stack([x + 0.17 * np.cos(t), l + 0.17 * np.sin(t) * math.sin(tilt), z + 0.17 * np.sin(t) * math.cos(tilt)], axis=1)
    tube(meshes['black'], ring, 0.015, 4)
    tube(meshes['black'], [(x, l, z), (x, 0.42, z - 0.09)], 0.022, 5)
    box(meshes['black'], [x, l, z], [0.30, 0.012, 0.03])


def steering_wheel(meshes):
    """Around the origin, facing the driver, who looks along +l."""
    t = np.linspace(0, 2 * np.pi, 49)
    ring = np.stack([0.172 * np.cos(t), np.zeros(49), 0.172 * np.sin(t)], axis=1)
    tube(meshes['cloth'], ring, 0.0155, 10)
    # A mark at the top shows how far the wheel is turned.
    mark = np.abs(t - np.pi / 2) < 0.14
    tube(meshes['belt'], ring[mark], 0.0163, 10)
    angles = np.linspace(0, 2 * np.pi, 25)[:-1]
    revolve(meshes['black'], np.array([0, 0.03, 0]), [0, -1.0, 0], [(0.058, 0.0), (0.058, 0.012), (0.045, 0.018), (0.030, 0.020), (0.028, 0.030), (0, 0.032)], angles)
    revolve(meshes['black'], np.array([0, 0.03, 0]), [0, 1.0, 0], [(0.058, 0.0), (0.028, 0.005), (0.024, 0.20)], angles)
    for a in (0, math.pi, -math.pi / 2):
        out = np.array([math.cos(a), 0, math.sin(a)])
        across = np.array([-math.sin(a), 0, math.cos(a)])
        start, end = out * 0.045 + [0, 0.02, 0], out * 0.165
        axes = [across, unit(np.cross(unit(end - start), across)), unit(end - start)]
        box(meshes['metal'], (start + end) / 2, [0.030, 0.005, np.linalg.norm(end - start)], axes, bevel=0.0015)
    for k in range(6):
        a = k * math.pi / 3
        revolve(meshes['metal'], np.array([0.045 * math.cos(a), 0.012, 0.045 * math.sin(a)]), [0, -1.0, 0], [(0.004, 0), (0.004, 0.004), (0, 0.004)], angles[::4])


def needle(meshes):
    """Points down from the origin, facing the driver."""
    p = [(-0.0028, -0.004, 0.012), (0.0028, -0.004, 0.012), (0.0011, -0.004, -0.047), (-0.0011, -0.004, -0.047)]
    sheet(meshes['belt'], p, (0, -1, 0))
    revolve(meshes['black'], np.zeros(3), [0, -1.0, 0], [(0.0085, 0.001), (0.0085, 0.006), (0, 0.007)], np.linspace(0, 2 * np.pi, 17)[:-1])


def tilted(place, tilt):
    """Turns points of a plane facing the driver into the car."""
    c, s = math.cos(tilt), math.sin(tilt)
    turn = np.array([[1, 0, 0], [0, c, s], [0, -s, c]])
    # The top leans away from the driver.
    return lambda p: np.asarray(p, float) @ np.array([[1, 0, 0], [0, c, -s], [0, s, c]]) + place, turn


def instruments(meshes):
    angles = np.linspace(0, 2 * np.pi, 41)[:-1]
    for name, place in DIALS.items():
        move, _ = tilted(np.array(place), DIAL_TILT)
        normal = move([0, -1.0, 0]) - place
        disc = np.stack([DIAL_RADIUS * np.cos(angles), np.zeros(40), DIAL_RADIUS * np.sin(angles)], axis=1)
        points = move(np.vstack([disc, [0, 0, 0]]))
        meshes[f'dial_{name}'].add(points, np.tile(normal, (41, 1)), [(i, (i + 1) % 40, 40) for i in range(40)])
        revolve(meshes['metal'], np.array(place), normal, [(DIAL_RADIUS + 0.004, 0.0), (DIAL_RADIUS + 0.003, 0.008), (DIAL_RADIUS, 0.009), (DIAL_RADIUS - 0.002, 0.001)], angles)
    # Plate behind the dials.
    x, l, z = DRIVER, 0.44, 0.895
    sheet(meshes['black'], [(x - 0.135, l - 0.02, z - 0.08), (x + 0.135, l - 0.02, z - 0.08), (x + 0.075, l + 0.03, z + 0.066), (x - 0.075, l + 0.03, z + 0.066)], unit(np.array([0, -1, 0.34])))


def controls(meshes, body):
    """Everything else within sight or reach of the driver."""
    black, metal, plastic = meshes['black'], meshes['metal'], meshes['plastic']
    round_ = np.linspace(0, 2 * np.pi, 17)[:-1]
    # Centre console with switches and two vents.
    face = unit(np.array([0, -1.0, 0.12]))
    up = unit(np.array([0, 0.12, 1.0]))
    axes = [[1, 0, 0], -face, up]
    box(metal, [0.0, 0.372, 0.735], [0.27, 0.022, 0.085], axes, bevel=0.006)
    for k in range(5):
        base = np.array([0.10 - 0.05 * k, 0.358, 0.737])
        revolve(black, base, face, [(0.009, 0), (0.009, 0.004), (0, 0.004)], round_[::2])
        tilt = 0.012 if k in (0, 1, 3) else -0.012
        tube(metal, [base, base + face * 0.02 + up * tilt], 0.003, 6)
    revolve(meshes['belt'], np.array([-0.118, 0.357, 0.76]), face, [(0.011, 0), (0.011, 0.007), (0.008, 0.009), (0, 0.009)], round_)
    for x in (0.61, -0.61, -0.215):
        box(black, [x, 0.372, 0.79], [0.125, 0.022, 0.052], axes, bevel=0.008)
        for k in range(3):
            box(plastic, np.array([x, 0.359, 0.79]) + up * (0.014 * (k - 1)), [0.112, 0.010, 0.0035], axes, bevel=0.001)
    # Name on the passenger side.
    c, w, h = np.array([-0.42, 0.360, 0.785]), 0.075, 0.0165
    sheet(meshes['name'], [c + [-w, 0, 0] - up * h, c + [w, 0, 0] - up * h, c + [w, 0, 0] + up * h, c + [-w, 0, 0] + up * h], face)
    # Gear lever and hydraulic handbrake.
    tube(metal, [(0.02, 0.13, 0.36), (0.03, 0.10, 0.47), (0.045, 0.085, 0.60)], 0.007, 8)
    revolve(black, np.array([0.045, 0.085, 0.60]), [0.05, -0.05, 1.0], [(0.012, -0.01), (0.022, 0.008), (0.024, 0.022), (0.017, 0.036), (0, 0.041)], round_)
    revolve(black, np.array([0.02, 0.13, 0.345]), [0, -0.05, 1.0], [(0.058, 0), (0.050, 0.02), (0.022, 0.055), (0.008, 0.075)], round_)
    tube(metal, [(0.075, -0.02, 0.35), (0.085, -0.03, 0.56)], 0.009, 8)
    tube(black, [(0.085, -0.03, 0.55), (0.09, -0.035, 0.66)], 0.016, 10)
    # Pedals and foot rest.
    for x, w in ((DRIVER + 0.10, 0.05), (DRIVER, 0.06), (DRIVER - 0.10, 0.045)):
        box(metal, [x, 0.66, 0.42], [w, 0.008, 0.085], [[1, 0, 0], [0, 0.9, 0.43], [0, -0.43, 0.9]], bevel=0.003)
        tube(black, [(x, 0.67, 0.44), (x, 0.74, 0.62)], 0.007, 6)
    sheet(metal, [(-0.56, 0.60, 0.26), (-0.16, 0.60, 0.26), (-0.16, 0.80, 0.42), (-0.56, 0.80, 0.42)], unit(np.array([0, -0.16, 0.2])))
    # Extinguisher ahead of the passenger seat.
    revolve(meshes['belt'], np.array([-0.17, 0.12, 0.30]), [-1.0, 0, 0], [(0, 0), (0.05, 0.005), (0.055, 0.02), (0.055, 0.30), (0.03, 0.335), (0.015, 0.34), (0.015, 0.36), (0, 0.36)], round_)
    # Mirror inside, under the roof.
    l, z = 0.235, 1.235
    box(black, [0, l, z], [0.235, 0.022, 0.062], bevel=0.009)
    sheet(metal, [(-0.110, l - 0.0115, z - 0.025), (0.110, l - 0.0115, z - 0.025), (0.110, l - 0.0115, z + 0.025), (-0.110, l - 0.0115, z + 0.025)], (0, -1, 0))
    tube(black, [(0, l + 0.01, z + 0.02), (0, 0.21, 1.285)], 0.007, 6)
    # Sun visors.
    for x in (0.30, -0.30):
        box(meshes['cloth'], [x, 0.10, 1.292], [0.36, 0.13, 0.012], [[1, 0, 0], [0, 0.97, -0.22], [0, 0.22, 0.97]], bevel=0.005)
    # Door cards: padded panel, pull and crank.
    for s in (1, -1):
        f = np.array([s, 1, 1])
        card = rounded([(0.56, 0.36, 0.04), (0.56, 0.84, 0.03), (-0.55, 0.84, 0.04), (-0.55, 0.36, 0.05)], 0.1)
        lift = lambda points, offset, g=f: body.side(points, SKIN - 0.004 - offset) * g
        turn = lambda q, g=f: -body.gradient(q * g) * g
        panel(meshes, 'cloth', lift, turn, card, gap=0, bevel=0.006, depth=0.012)
        x = float(body.side(np.array([[0.0, 0.70]]), SKIN)[0, 0])
        tube(black, np.array([(x, 0.18, 0.70), (x - 0.04, 0.15, 0.70), (x - 0.04, -0.05, 0.70), (x, -0.08, 0.70)]) * f, 0.011, 8)
        revolve(black, np.array([x, 0.30, 0.60]) * f, [-s, 0, 0], [(0.022, 0), (0.022, 0.018), (0, 0.02)], round_)
        tube(metal, np.array([(x - 0.022, 0.30, 0.60), (x - 0.028, 0.235, 0.565)]) * f, 0.006, 6)


def build_light(meshes, body):
    """What the windows show from outside."""
    before, Detail.scale = Detail.scale, 3.0
    tiziu_skins(meshes, body)
    shell(meshes, body)
    cage(meshes, body, 4)
    dashboard(meshes, False)
    light_wheel(meshes)
    for x in (DRIVER, -DRIVER):
        seat(meshes, x, False)
    Detail.scale = before


def build_cabin(parts, body):
    """Detailed cabin, for the camera at the eyes of the driver."""
    meshes = parts['cabin']
    tiziu_skins(meshes, body)
    shell(meshes, body)
    cage(meshes, body, 10)
    dashboard(meshes, True)
    for x in (DRIVER, -DRIVER):
        seat(meshes, x, True)
    instruments(meshes)
    controls(meshes, body)
    steering_wheel(parts['steering'])
    needle(parts['needle'])
