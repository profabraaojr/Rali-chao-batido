"""Inside of the RX-01: a light version, seen through the windows, and the cabin of the driver."""

import math

import numpy as np

import interior
from interior import DRIVER, extrude, loft, sheet, skins
from rx01 import AXLE_HEIGHT, REAR, new_meshes, window_outlines
from surface import Detail, panel, resample, rounded, unit
from tiziu import box, revolve, tube

FLOOR, WALL, TAIL, WELL, HOOP = 0.33, 0.70, -1.62, 0.56, -0.62
SEAT_MOVE = np.array([0, 0.10, 0.085])  # from the seats of the Tiziu
WHEEL = ((DRIVER, 0.30, 0.945), math.radians(22))
SCREEN = ((DRIVER, 0.492, 0.990), math.radians(16))
SCREEN_SIZE = (0.176, 0.088)


def shell(meshes, body):
    t = np.linspace(math.pi - 0.8, -0.1, 11)
    arch = np.stack([np.maximum(TAIL, REAR + WELL * np.cos(t)), np.maximum(FLOOR, AXLE_HEIGHT + WELL * np.sin(t))], axis=1)
    wall = np.concatenate([[(TAIL, 0.96), (TAIL, FLOOR + 0.02)], arch[1:], [(WALL, FLOOR)]])
    skins(meshes, body, window_outlines(body), wall, body.mark(1.02, 1.005), body.mark(-1.785, 1.04), rim=0.030)
    dark = meshes['carpet']
    for w, l0, l1 in ((0.745, REAR + WELL, WALL), (0.60, TAIL, REAR + WELL)):
        sheet(dark, [(-w, l0, FLOOR), (w, l0, FLOOR), (w, l1, FLOOR), (-w, l1, FLOOR)], (0, 0, 1))
    sheet(dark, [(-0.755, WALL, FLOOR), (0.755, WALL, FLOOR), (0.755, WALL, 0.80), (-0.755, WALL, 0.80)], (0, -1, 0))
    # Partition and shelf behind the seats, below the rear window.
    sheet(dark, [(-0.66, TAIL, FLOOR), (0.66, TAIL, FLOOR), (0.66, TAIL, 0.965), (-0.66, TAIL, 0.965)], (0, 1, 0))
    sheet(dark, [(-0.68, TAIL, 0.965), (0.68, TAIL, 0.965), (0.62, -1.73, 0.985), (-0.62, -1.73, 0.985)], (0, 0, 1))
    for s in (1, -1):
        extrude(meshes['lining'], arch, *sorted((s * 0.46, s * 0.735)), ends=(s > 0, s < 0))


def cage(meshes, body, sides):
    look, r = meshes['cage'], 0.021
    _, along = body.seam(np.linspace(body.mark(0.80, 1.115), body.mark(-0.55, 1.505), 12), -0.066)
    top = np.array([0.50, HOOP, 1.425])
    for s in (1, -1):
        f = np.array([s, 1, 1])
        bar = lambda *points: tube(look, np.array(points) * f, r, sides)
        tube(look, np.concatenate([[(0.70, 0.67, FLOOR), (0.705, 0.68, 0.93)], along[1:]]) * f, r, sides)
        bar((0.70, HOOP, FLOOR), (0.70, HOOP, 0.92), (0.63, HOOP, 1.20), (0.572, HOOP, 1.375), top)
        bar((0.54, HOOP, 1.39), (0.50, -1.28, 0.80))
        bar((0.70, 0.66, 0.72), (0.70, HOOP, 0.42))
        bar((0.70, 0.66, 0.42), (0.70, HOOP, 0.72))
        bar((0.47, HOOP, 1.425), (-0.45, 0.08, 1.375))
        bar((0.60, HOOP, 1.28), (-0.69, HOOP, 0.46))
    tube(look, [top, top * [-1, 1, 1]], r, sides)
    tube(look, [(0.70, HOOP, 0.86), (-0.70, HOOP, 0.86)], r, sides)


def seat(meshes, x, fine):
    """The racing seat shared with the Tiziu, in the place it has in this car."""
    made = new_meshes()
    interior.seat(made, x, fine)
    for kind, mesh in made.items():
        for points, normals, faces in zip(mesh.points, mesh.normals, _own_faces(mesh)):
            meshes[kind].add(points + SEAT_MOVE, normals, faces)


def _own_faces(mesh):
    """Faces of each piece, counted from its own first point."""
    base = 0
    for points, faces in zip(mesh.points, mesh.faces):
        yield faces - base
        base += len(points)


def turned(place, tilt, points):
    """Moves points of a plane that faces the driver into the car, leaning the top away."""
    c, s = math.cos(tilt), math.sin(tilt)
    return np.asarray(points, float) @ np.array([[1, 0, 0], [0, c, -s], [0, s, c]]) + place


def dashboard(meshes):
    top = rounded([(0.98, 0.93), (0.95, 0.968, 0.02), (0.62, 0.950, 0.05), (0.505, 0.915, 0.03), (0.485, 0.86, 0.03),
                   (0.53, 0.77, 0.04), (0.66, 0.73, 0.03), (0.98, 0.74)], 1)
    extrude(meshes['cloth'], top, -0.735, 0.735)
    extrude(meshes['carbon'], rounded([(-0.30, FLOOR), (0.60, FLOOR), (0.60, 0.80), (0.475, 0.82, 0.02), (0.30, 0.60, 0.05), (-0.05, 0.50, 0.1), (-0.30, 0.46, 0.03)], 1), -0.115, 0.115)
    # Housing of the digital display.
    (x, l, z), tilt = SCREEN
    axes = turned(np.zeros(3), tilt, np.eye(3))
    box(meshes['plastic'], np.array([x, l + 0.020, z]), [SCREEN_SIZE[0] + 0.026, 0.036, SCREEN_SIZE[1] + 0.026], axes, bevel=0.008)
    box(meshes['black'], [x, l + 0.06, z - 0.05], [0.09, 0.08, 0.07])


def cowl(meshes, body):
    """Closes the space between the dashboard and the curved foot of the windscreen."""
    x = np.linspace(-0.74, 0.74, 13)
    high = body.top(np.stack([np.full(13, body.mark(1.02, 1.005) + 0.045), x], axis=1), interior.SKIN + 0.002)
    low = np.stack([x, np.full(13, 0.93), np.full(13, 0.950)], axis=1)
    low[:, 1] = np.minimum(low[:, 1], high[:, 1] - 0.005)
    loft(meshes['cloth'], np.stack([low, high]), toward=(0, 0, 1.3))


def light_wheel(meshes):
    place, tilt = WHEEL
    t = np.linspace(0, 2 * np.pi, 13)
    tube(meshes['black'], turned(place, tilt, np.stack([0.165 * np.cos(t), 0 * t, 0.165 * np.sin(t)], axis=1)), 0.015, 4)
    box(meshes['black'], place, [0.30, 0.012, 0.04])


def steering_wheel(meshes):
    """Flat at the bottom, with a plate for buttons. Around the origin, facing the driver."""
    t = np.linspace(0, 2 * np.pi, 49)
    ring = np.stack([0.168 * np.cos(t), np.zeros(49), np.maximum(0.168 * np.sin(t), -0.125)], axis=1)
    tube(meshes['cloth'], ring, 0.0165, 10)
    tube(meshes['button'], ring[np.abs(t - np.pi / 2) < 0.14], 0.0172, 10)
    plate = rounded([(-0.085, -0.050, 0.02), (0.085, -0.050, 0.02), (0.100, 0.040, 0.02), (-0.100, 0.040, 0.02)], 0.05)
    flat = lambda p, o: np.stack([p[:, 0], np.full(len(p), 0.012 - o), p[:, 1]], axis=1)
    panel(meshes, 'carbon', flat, lambda p: np.tile([0, -1.0, 0], (len(p), 1)), plate, gap=0, bevel=0.002, depth=0.012)
    for a, b in (((0.085, 0.012, 0.010), (0.162, 0.0, 0.020)), ((-0.085, 0.012, 0.010), (-0.162, 0.0, 0.020)), ((0.0, 0.012, -0.045), (0.0, 0.0, -0.122))):
        a, b = np.array(a), np.array(b)
        along = unit(b - a)
        across = unit(np.cross([0, 1.0, 0], along))
        box(meshes['metal'], (a + b) / 2, [0.032, 0.006, np.linalg.norm(b - a) + 0.01], [across, np.cross(along, across), along], bevel=0.002)
    round_ = np.linspace(0, 2 * np.pi, 25)[:-1]
    revolve(meshes['black'], np.array([0, 0.012, 0]), [0, -1.0, 0], [(0.034, 0), (0.034, 0.012), (0.028, 0.016), (0, 0.017)], round_)
    revolve(meshes['black'], np.array([0, 0.016, 0]), [0, 1.0, 0], [(0.036, 0), (0.030, 0.02), (0.022, 0.20)], round_)
    for x, z, kind in ((0.070, 0.018, 'belt'), (-0.070, 0.018, 'button'), (0.062, -0.022, 'rim'), (-0.062, -0.022, 'caliper')):
        revolve(meshes[kind], np.array([x, 0.012, z]), [0, -1.0, 0], [(0.0085, 0), (0.0085, 0.006), (0.006, 0.008), (0, 0.008)], round_[::2])


def screen(meshes):
    """Surface on which the game draws the instruments."""
    w, h = SCREEN_SIZE[0] / 2, SCREEN_SIZE[1] / 2
    sheet(meshes['screen'], [(-w, 0, -h), (w, 0, -h), (w, 0, h), (-w, 0, h)], (0, -1, 0))


def controls(meshes, body):
    black, metal = meshes['black'], meshes['metal']
    round_ = np.linspace(0, 2 * np.pi, 17)[:-1]
    # Switches on the slope of the console.
    low, high = np.array([0, 0.325, 0.632]), np.array([0, 0.455, 0.795])
    up = unit(high - low)
    face = np.array([0, -up[2], up[1]])
    axes = [[1, 0, 0], -face, up]
    box(black, (low + high) / 2 + face * 0.002, [0.19, 0.008, 0.20], axes, bevel=0.003)
    kinds = ('belt', 'button', 'rim', 'metal', 'caliper', 'rim')
    for row in range(4):
        for k in range(4):
            place = low + up * (0.030 + 0.046 * row) + np.array([0.066 - 0.044 * k, 0, 0]) + face * 0.006
            if row == 3:
                revolve(black, place, face, [(0.010, 0), (0.010, 0.004), (0, 0.004)], round_[::2])
                tube(metal, [place, place + face * 0.022 + up * (0.012 if k % 2 else -0.012)], 0.003, 6)
            else:
                box(meshes[kinds[(row * 3 + k) % 6]], place, [0.026, 0.010, 0.026], axes, bevel=0.003)
    # Sequential lever and hydraulic handbrake, both tall and close to the wheel.
    tube(metal, [(0.085, 0.24, 0.56), (0.105, 0.20, 0.72), (0.120, 0.18, 0.83)], 0.010, 10)
    revolve(meshes['caliper'], np.array([0.120, 0.18, 0.82]), [0.1, -0.1, 1.0], [(0.014, 0), (0.021, 0.010), (0.022, 0.040), (0.016, 0.054), (0, 0.058)], round_)
    box(metal, [0.085, 0.24, 0.565], [0.05, 0.10, 0.03])
    tube(metal, [(0.035, 0.10, 0.52), (0.045, 0.06, 0.74)], 0.010, 10)
    tube(black, [(0.044, 0.065, 0.72), (0.050, 0.04, 0.86)], 0.017, 12)
    box(metal, [0.035, 0.10, 0.525], [0.045, 0.12, 0.03])
    # Pedals, foot rest and plate for the feet of the co-driver.
    for x, w in ((DRIVER + 0.10, 0.055), (DRIVER, 0.065), (DRIVER - 0.10, 0.05)):
        box(metal, [x, 0.60, 0.50], [w, 0.008, 0.095], [[1, 0, 0], [0, 0.9, 0.43], [0, -0.43, 0.9]], bevel=0.003)
        tube(black, [(x, 0.61, 0.48), (x, 0.66, 0.37)], 0.008, 6)
    box(meshes['carbon'], [DRIVER + 0.21, 0.58, 0.42], [0.07, 0.012, 0.20], [[1, 0, 0], [0, 0.8, 0.6], [0, -0.6, 0.8]])
    sheet(metal, [(-0.58, 0.44, 0.345), (-0.18, 0.44, 0.345), (-0.18, 0.64, 0.50), (-0.58, 0.64, 0.50)], unit(np.array([0, -0.155, 0.2])))
    # Extinguishers behind the seats, inside mirror and nets of the doors.
    for x in (0.16, -0.16):
        revolve(meshes['belt'], np.array([x - 0.15, -0.90, 0.41]), [1.0, 0, 0], [(0, 0), (0.05, 0.005), (0.058, 0.02), (0.058, 0.26), (0.03, 0.29), (0, 0.30)], round_)
    l, z = 0.31, 1.335
    box(black, [0, l, z], [0.235, 0.022, 0.058], bevel=0.009)
    sheet(metal, [(-0.110, l - 0.0115, z - 0.023), (0.110, l - 0.0115, z - 0.023), (0.110, l - 0.0115, z + 0.023), (-0.110, l - 0.0115, z + 0.023)], (0, -1, 0))
    tube(black, [(0, l + 0.01, z + 0.02), (0, 0.27, 1.375)], 0.007, 6)
    # Door cards of carbon fibre with a strap.
    for s in (1, -1):
        f = np.array([s, 1, 1])
        card = rounded([(0.62, 0.42, 0.04), (0.62, 0.93, 0.03), (-0.52, 0.93, 0.04), (-0.52, 0.42, 0.05)], 0.1)
        lift = lambda points, offset, g=f: body.side(points, interior.SKIN - 0.004 - offset) * g
        turn = lambda q, g=f: -body.gradient(q * g) * g
        panel(meshes, 'carbon', lift, turn, card, gap=0, bevel=0.006, depth=0.012)
        x = float(body.side(np.array([[0.0, 0.80]]), interior.SKIN)[0, 0])
        tube(meshes['belt'], np.array([(x, 0.20, 0.82), (x - 0.03, 0.12, 0.80), (x - 0.03, 0.02, 0.80), (x, -0.06, 0.82)]) * f, 0.009, 6)


def build_light(meshes, body):
    before, Detail.scale = Detail.scale, 3.0
    shell(meshes, body)
    cage(meshes, body, 4)
    dashboard(meshes)
    cowl(meshes, body)
    light_wheel(meshes)
    for x in (DRIVER, -DRIVER):
        seat(meshes, x, False)
    Detail.scale = before


def build_cabin(body):
    """Parts of the detailed cabin by name."""
    Detail.scale = 1.0
    parts = {name: new_meshes() for name in ('Interior', 'Cockpit', 'DriverSeat', 'PassengerSeat', 'steering', 'screen')}
    shell(parts['Interior'], body)
    cage(parts['Interior'], body, 12)
    dashboard(parts['Cockpit'])
    cowl(parts['Cockpit'], body)
    controls(parts['Cockpit'], body)
    seat(parts['DriverSeat'], DRIVER, True)
    seat(parts['PassengerSeat'], -DRIVER, True)
    steering_wheel(parts['steering'])
    screen(parts['screen'])
    return parts
