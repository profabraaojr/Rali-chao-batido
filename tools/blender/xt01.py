"""
Chão Batido XT-01, a tube frame off-road buggy. Coordinates as in the other cars: x to the left,
l forward, z up, in metres, with the origin on the ground in the middle of the wheelbase.
"""

import math

import numpy as np

import interior
from interior import extrude, loft, sheet
from surface import Detail, Mesh, unit
from tiziu import block, box, revolve, tube

WHEEL_RADIUS = AXLE_HEIGHT = 0.45
TRACK, WHEELBASE = 1.86, 2.70
FRONT, REAR = WHEELBASE / 2, -WHEELBASE / 2
DRIVER = 0.34
SEAT_MOVE = np.array([0, 0.10, 0.27])  # from the seats of the Tiziu
WHEEL = ((DRIVER, 0.20, 1.17), math.radians(22))
SCREEN = ((DRIVER, 0.47, 1.235), math.radians(14))
SCREEN_SIZE = (0.19, 0.095)

# Hub and chassis ends of the moving parts, relative to the hub at rest, for a left wheel.
# The same numbers are in src/app/car-catalog.ts, with x and z only.
LINKS = {
    'spring': ((-0.17, 0.0, 0.03), (-0.44, 0.0, 0.62)),
    'arm': ((-0.15, 0.0, -0.17), (-0.64, 0.0, -0.02)),
    'shaft': ((-0.08, 0.0, 0.0), (-0.70, 0.0, 0.03)),
}
MOVING = ('hub_front', 'hub_rear', *LINKS)
MATERIALS = ('paint', 'black', 'plastic', 'metal', 'rubber', 'rim', 'caliper', 'amber', 'cloth', 'lining', 'carpet',
             'cage', 'belt', 'lens', 'led', 'red', 'reverse', 'sticker', 'screen', 'suit', 'helmet', 'visor', 'glove', 'boot', 'trim_orange')
EXTRAS = ('Extra_lamps', 'Extra_guards', 'Extra_decals')
AXIS_X = np.array([1.0, 0, 0])
# Width of the sticker board on each side, and its height from and to.
BOARD = (0.50, (0.73, 0.94))
STICKER_SCALE = 0.00028


def new_meshes():
    return {m: Mesh() for m in MATERIALS}


def sides():
    return 5 if Detail.scale > 1 else 9


def bar(mesh, *points, radius=0.034):
    """Tube along straight pieces, with a small ball at each bend so that the joint is closed."""
    points = np.array(points, float)
    for a, b in zip(points[:-1], points[1:]):
        tube(mesh, [a, b], radius, sides())


def both(mesh, *points, radius=0.034):
    for s in (1, -1):
        bar(mesh, *(np.array(points, float) * [s, 1, 1]), radius=radius)


def disc(mesh, center, axis, radius, depth, parts=14):
    angles = np.linspace(0, 2 * np.pi, parts + 1)[:-1]
    revolve(mesh, np.array(center, float), axis, [(0, 0), (radius, 0), (radius, depth), (0, depth)], angles)


def lamp(meshes, center, radius, look='led', facing=1):
    x, l, z = center
    disc(meshes['black'], (x, l - facing * 0.07, z), [0, facing, 0], radius * 1.18, 0.07)
    disc(meshes[look], (x, l, z), [0, facing, 0], radius, 0.012)


def frame(meshes):
    """The tube frame: floor, cage, nose, tail and bumpers."""
    main = meshes['paint']
    # Floor rails and cross members.
    both(main, (0.46, -1.72, 0.56), (0.62, -0.80, 0.55), (0.66, 0.70, 0.55), (0.44, 1.72, 0.60))
    for l, w in ((-1.72, 0.46), (-0.80, 0.62), (0.0, 0.64), (0.70, 0.66), (1.72, 0.44)):
        bar(main, (-w, l, 0.555), (w, l, 0.555))
    # Cage: front and rear hoops joined at the roof.
    both(main, (0.66, 0.70, 0.55), (0.66, 0.62, 1.05), (0.56, 0.22, 1.76), radius=0.042)
    both(main, (0.64, -0.78, 0.55), (0.66, -0.78, 1.15), (0.57, -0.76, 1.84), radius=0.042)
    both(main, (0.56, 0.22, 1.76), (0.57, -0.76, 1.84), radius=0.042)
    bar(main, (-0.56, 0.22, 1.76), (0.56, 0.22, 1.76), radius=0.042)
    bar(main, (-0.57, -0.76, 1.84), (0.57, -0.76, 1.84), radius=0.042)
    bar(main, (-0.56, -0.27, 1.80), (0.56, -0.27, 1.80), radius=0.028)
    bar(main, (-0.57, -0.76, 1.84), (0.56, 0.22, 1.76), radius=0.026)
    bar(main, (-0.64, -0.79, 0.56), (0.57, -0.79, 1.80), radius=0.028)
    bar(main, (0.64, -0.79, 0.56), (-0.57, -0.79, 1.80), radius=0.028)
    bar(main, (-0.66, -0.78, 1.15), (0.66, -0.78, 1.15), radius=0.03)
    bar(main, (-0.66, 0.62, 1.05), (0.66, 0.62, 1.05), radius=0.03)
    # Doors: two bars and a brace, open above them.
    both(main, (0.67, 0.64, 0.98), (0.70, -0.04, 0.90), (0.67, -0.78, 1.02))
    both(main, (0.67, 0.66, 0.72), (0.67, -0.78, 0.72), radius=0.028)
    both(main, (0.70, -0.04, 0.90), (0.66, 0.0, 0.56), radius=0.028)
    # Stays down to the tail, and towers of the rear suspension.
    both(main, (0.57, -0.76, 1.84), (0.46, -1.45, 1.10), (0.46, -1.74, 0.80), (0.46, -1.72, 0.56))
    both(main, (0.66, -0.78, 1.10), (0.46, -1.45, 1.10))
    bar(main, (-0.46, -1.45, 1.10), (0.46, -1.45, 1.10))
    both(main, (0.46, -1.45, 1.10), (0.50, -1.25, 0.56), radius=0.028)
    # Nose: from the front hoop down to the bumper, with the towers of the front suspension.
    both(main, (0.66, 0.62, 1.05), (0.46, 1.38, 1.09), (0.40, 1.74, 0.86), (0.44, 1.72, 0.60))
    both(main, (0.46, 1.38, 1.09), (0.50, 1.22, 0.57), radius=0.028)
    bar(main, (-0.46, 1.38, 1.09), (0.46, 1.38, 1.09))
    bar(main, (-0.40, 1.74, 0.86), (0.40, 1.74, 0.86))
    # Lines of the second colour over the nose.
    both(meshes['amber'], (0.26, 0.64, 1.08), (0.24, 1.38, 1.14), (0.24, 1.77, 0.88), radius=0.022)
    bar(meshes['amber'], (-0.24, 1.38, 1.14), (0.24, 1.38, 1.14), radius=0.022)
    # Bumpers.
    for end in (1, -1):
        guard = meshes['paint']
        bar(guard, (-0.66, end * 1.86, 0.66), (-0.45, end * 2.00, 0.66), (0.45, end * 2.00, 0.66), (0.66, end * 1.86, 0.66), radius=0.04)
        both(guard, (0.45, end * 2.00, 0.66), (0.44, end * 1.72, 0.60), radius=0.03)
        both(guard, (0.30, end * 2.00, 0.66), (0.30, end * 1.74, 0.82), radius=0.025)


def panels(meshes):
    """The few closed surfaces: nose plate, side skirts, floor, firewall and skid plates."""
    nose = [(-0.30, 0.66, 1.06), (0.30, 0.66, 1.06), (0.27, 1.38, 1.11), (-0.27, 1.38, 1.11)]
    sheet(meshes['paint'], nose, unit(np.array([0, -0.07, 1.0])))
    sheet(meshes['paint'], nose[::-1], (0, 0, -1))
    for s in (1, -1):
        side = [(s * 0.675, -0.76, 0.56), (s * 0.675, 0.68, 0.56), (s * 0.675, 0.66, 0.72), (s * 0.675, -0.77, 0.72)]
        sheet(meshes['paint'], side, (s, 0, 0))
        sheet(meshes['black'], side[::-1], (-s, 0, 0))
    floor = [(-0.60, -0.80, 0.545), (0.60, -0.80, 0.545), (0.62, 0.70, 0.545), (-0.62, 0.70, 0.545)]
    sheet(meshes['metal'], floor, (0, 0, 1))
    sheet(meshes['black'], floor[::-1], (0, 0, -1))
    for end in (1, -1):
        plate = [(-0.42, end * 0.75, 0.50), (0.42, end * 0.75, 0.50), (0.36, end * 1.70, 0.54), (-0.36, end * 1.70, 0.54)]
        sheet(meshes['metal'], plate, (0, 0, 1))
        sheet(meshes['metal'], plate[::-1], (0, 0, -1))
    wall = [(-0.60, -0.80, 0.55), (0.60, -0.80, 0.55), (0.60, -0.80, 1.14), (-0.60, -0.80, 1.14)]
    sheet(meshes['black'], wall, (0, 1, 0))
    sheet(meshes['black'], wall[::-1], (0, -1, 0))


def mechanics(meshes):
    """Engine and radiator behind the seats, differentials, steering rack and exhaust."""
    black, metal = meshes['black'], meshes['metal']
    box(black, [0, -1.12, 0.78], [0.56, 0.52, 0.36], bevel=0.03)
    box(metal, [0, -1.10, 1.02], [0.40, 0.42, 0.12], bevel=0.02)
    for k in range(4):
        tube(metal, [(-0.14 + 0.094 * k, -1.02, 1.07), (-0.14 + 0.094 * k, -0.90, 1.12), (-0.16, -0.86, 1.14)], 0.025, sides())
    disc(metal, (0.30, -1.34, 0.92), [1.0, 0, 0], 0.10, 0.09)
    disc(black, (0.39, -1.34, 0.92), [1.0, 0, 0], 0.055, 0.02)
    box(black, [0, -1.56, 0.98], [0.66, 0.07, 0.34], bevel=0.01)
    for k in range(7):
        box(metal, [0, -1.60, 0.84 + 0.045 * k], [0.62, 0.01, 0.014])
    tube(metal, [(-0.20, -1.34, 0.86), (-0.34, -1.55, 0.92), (-0.36, -1.82, 1.05), (-0.36, -1.90, 1.24)], 0.045, sides())
    for l in (FRONT, REAR):
        disc(black, (-0.17, l, 0.45), [1.0, 0, 0], 0.13, 0.34)
        tube(metal, [(0, l * 0.62, 0.50), (0, l * 0.92, 0.46)], 0.035, sides())
    tube(metal, [(-0.55, 1.20, 0.62), (0.55, 1.20, 0.62)], 0.03, sides())
    tube(black, [(DRIVER, 0.30, 1.13), (DRIVER * 0.5, 0.80, 0.85), (0.12, 1.20, 0.63)], 0.022, sides())
    box(meshes['caliper'], [-0.30, -0.93, 1.24], [0.16, 0.10, 0.12], bevel=0.02)


def lights(meshes):
    for s in (1, -1):
        lamp(meshes, (s * 0.25, 1.86, 0.84), 0.085)
        tube(meshes['black'], [(s * 0.25, 1.79, 0.84), (s * 0.38, 1.74, 0.86)], 0.018, sides())
        box(meshes['black'], [s * 0.40, -1.80, 0.90], [0.17, 0.06, 0.10], bevel=0.008)
        box(meshes['red'], [s * 0.42, -1.832, 0.90], [0.09, 0.012, 0.07])
        box(meshes['reverse'], [s * 0.34, -1.832, 0.90], [0.05, 0.012, 0.07])
        # Mirrors on the front hoop.
        tube(meshes['black'], [(s * 0.66, 0.55, 1.18), (s * 0.82, 0.52, 1.24)], 0.016, sides())
        box(meshes['plastic'], [s * 0.86, 0.52, 1.26], [0.12, 0.06, 0.10], bevel=0.02)
        box(meshes['lens'], [s * 0.86, 0.487, 1.26], [0.10, 0.008, 0.08])


def seat(meshes, x, fine):
    """The racing seat shared with the Tiziu, higher in this car."""
    made = {m: Mesh() for m in MATERIALS}
    interior.seat(made, x, fine)
    for kind, mesh in made.items():
        for points, normals, faces in zip(mesh.points, mesh.normals, own_faces(mesh)):
            meshes[kind].add(points + SEAT_MOVE, normals, faces)


def own_faces(mesh):
    base = 0
    for points, faces in zip(mesh.points, mesh.faces):
        yield faces - base
        base += len(points)


def dashboard(meshes, fine):
    profile = [(0.60, 1.07), (0.56, 1.20), (0.46, 1.19), (0.44, 1.08)]
    extrude(meshes['plastic'], profile, -0.60, 0.60)
    for k in range(6 if fine else 0):
        disc(meshes['caliper' if k % 3 == 0 else 'metal'], (-0.30 + 0.085 * k, 0.45, 1.12), [0, -1.0, 0], 0.014, 0.016, 8)
    box(meshes['black'], [0, 0.02, 0.66], [0.20, 0.72, 0.16], bevel=0.03)
    tube(meshes['metal'], [(0.02, 0.06, 0.74), (0.04, 0.12, 0.98)], 0.016, sides())
    disc(meshes['caliper'], (0.04, 0.12, 0.98), [0, 0.2, 1.0], 0.035, 0.035)


def light_wheel(meshes):
    (x, l, z), tilt = WHEEL
    t = np.linspace(0, 2 * np.pi, 15)
    ring = np.stack([x + 0.17 * np.cos(t), l + 0.17 * np.sin(t) * math.sin(tilt), z + 0.17 * np.sin(t) * math.cos(tilt)], axis=1)
    tube(meshes['black'], ring, 0.016, 5)
    tube(meshes['black'], [(x, l, z), (x, 0.46, z - 0.08)], 0.022, 5)


def build_interior(meshes):
    """Seen from outside: seats, wheel and dashboard."""
    for s in (1, -1):
        seat(meshes, s * DRIVER, False)
    dashboard(meshes, False)
    light_wheel(meshes)


def build_cabin():
    """For the camera at the eyes of the driver: the wheel and the display are apart."""
    cabin, steering, screen = new_meshes(), new_meshes(), new_meshes()
    dashboard(cabin, True)
    for s in (1, -1):
        seat(cabin, s * DRIVER, True)
        for l in (0.52, 0.62):
            box(cabin['metal'], [DRIVER - 0.1 + (0.2 if l > 0.55 else 0), l, 0.64], [0.07, 0.02, 0.12], bevel=0.006)
    interior.steering_wheel(steering)
    w, h = SCREEN_SIZE
    sheet(screen['screen'], [(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)], (0, -1, 0))
    box(screen['black'], [0, 0.015, 0], [w + 0.016, 0.02, h + 0.016], bevel=0.006)
    return {'Cockpit': cabin, 'steering': steering, 'screen': screen}


def extras():
    """Optional parts of the garage, each in its own object."""
    lamps, guards, decals = new_meshes(), new_meshes(), new_meshes()
    bar(lamps['black'], (-0.52, 0.24, 1.86), (0.52, 0.24, 1.86), radius=0.022)
    for x in (-0.39, -0.13, 0.13, 0.39):
        lamp(lamps, (x, 0.32, 1.88), 0.075)
    for s in (1, -1):
        bar(guards['metal'], (s * 0.67, 0.66, 0.56), (s * 0.88, 0.56, 0.52), (s * 0.88, -0.66, 0.52), (s * 0.66, -0.76, 0.56), radius=0.035)
        bar(guards['metal'], (s * 0.67, 0.0, 0.55), (s * 0.88, 0.0, 0.52), radius=0.028)
    bar(guards['metal'], (-0.45, 2.00, 0.66), (-0.34, 2.05, 1.02), (0.34, 2.05, 1.02), (0.45, 2.00, 0.66), radius=0.03)
    for x in (-0.15, 0.15):
        bar(guards['metal'], (x, 2.00, 0.66), (x, 2.05, 1.02), radius=0.022)
    for s in (1, -1):
        # A board on each side with the sticker of the game.
        w, (low, high) = BOARD[0] / 2, BOARD[1]
        corners = [(s * 0.69, w, low), (s * 0.69, -w, low), (s * 0.69, -w, high), (s * 0.69, w, high)]
        order = corners if s < 0 else [corners[1], corners[0], corners[3], corners[2]]
        sheet(decals['sticker'], order, (s, 0, 0))
    return {'Extra_lamps': lamps, 'Extra_guards': guards, 'Extra_decals': decals}


def ball(mesh, center, radius, parts=10):
    t = np.linspace(0, math.pi, parts // 2 + 3)
    rows = np.stack([radius * np.sin(t), -radius * np.cos(t)], axis=1)
    revolve(mesh, np.array(center, float), [0, 0, 1.0], rows, np.linspace(0, 2 * np.pi, parts + 1)[:-1])


def limb(mesh, start, end, thick, thin, parts):
    """Arm or leg: narrower at the far end, with rounded joints."""
    start, end = np.array(start, float), np.array(end, float)
    angles = np.linspace(0, 2 * np.pi, parts + 1)[:-1]
    revolve(mesh, start, end - start, [(thick, 0), (thin, float(np.linalg.norm(end - start)))], angles)
    ball(mesh, start, thick, parts)
    ball(mesh, end, thin, parts)


def ring_loft(mesh, rings, x, parts, away, turns=(0.0, 2 * math.pi)):
    """Surface through horizontal rings (z, half width, depth to the front, depth to the back, middle l)."""
    t = np.linspace(*turns, parts + 1)
    grid = [np.stack([x + w * np.cos(t), l + np.where(np.sin(t) > 0, front, back) * np.sin(t), np.full(len(t), z)], axis=1)
            for z, w, front, back, l in rings]
    loft(mesh, grid, away=away)


def helmet(meshes, x, fine):
    """Closed helmet: white shell with a chin bar, dark visor, black stripes and vents."""
    l, z = -0.40, 1.53
    parts = 24 if fine else 10
    shape = ((-0.135, 0.100, 0.118, 0.090), (-0.095, 0.130, 0.165, 0.122), (-0.045, 0.142, 0.172, 0.145), (0.020, 0.146, 0.160, 0.156),
             (0.075, 0.138, 0.146, 0.152), (0.120, 0.110, 0.112, 0.125), (0.150, 0.068, 0.070, 0.080), (0.163, 0.004, 0.004, 0.004))
    middle = [x, l, z]
    ring_loft(meshes['helmet'], [(z + h, w, f, b, l) for h, w, f, b in shape], x, parts, middle)
    front = lambda h, grow: (z + h, float(np.interp(h, [s[0] for s in shape], [s[1] for s in shape])) * grow,
                             float(np.interp(h, [s[0] for s in shape], [s[2] for s in shape])) * grow,
                             float(np.interp(h, [s[0] for s in shape], [s[3] for s in shape])) * grow, l)
    ring_loft(meshes['visor'], [front(h, 1.025) for h in (-0.028, 0.005, 0.040, 0.062)], x, parts, middle, (0.10 * math.pi, 0.90 * math.pi))
    for turns in ((-0.30 * math.pi, 0.10 * math.pi), (0.90 * math.pi, 1.30 * math.pi)):
        ring_loft(meshes['black'], [front(h, 1.02) for h in (-0.015, 0.020, 0.055)], x, max(4, parts // 4), middle, turns)
    ring_loft(meshes['black'], [front(h, 1.02) for h in (-0.135, -0.112)], x, parts, middle)
    box(meshes['black'], [x, l + 0.166, z - 0.078], [0.085, 0.014, 0.034], bevel=0.006)
    box(meshes['black'], [x, l + 0.052, z + 0.150], [0.070, 0.060, 0.016], bevel=0.008)
    for s in (1, -1):
        disc(meshes['black'], (x + s * 0.140, l + 0.035, z + 0.012), [s, 0, 0], 0.028, 0.016, 10)


def glove(meshes, side, elbow, fine):
    """
    Hand on the rim of the steering wheel, at nine or three o'clock. The wrist is straight: the hand
    goes on in the line of the forearm, the fingers close round the rim and the thumb lies on top.
    """
    (x, l, z), tilt = WHEEL
    t = 0.12 if side > 0 else math.pi - 0.12
    centre = np.array([x + 0.172 * math.cos(t), l + 0.172 * math.sin(t) * math.sin(tilt), z + 0.172 * math.sin(t) * math.cos(tilt)])
    out = unit(np.array([math.cos(t), math.sin(t) * math.sin(tilt), math.sin(t) * math.cos(tilt)]))
    far = np.array([0, math.cos(tilt), -math.sin(tilt)])  # away from the driver
    up = unit(np.cross(out, far)) * (1 if side > 0 else -1)
    look, round_ = meshes['glove'], 7 if fine else 4
    place = lambda angle, radius, lift: centre + up * lift + radius * (math.cos(angle) * out + math.sin(angle) * far)
    # The palm rests on the outer side of the rim, turned towards the forearm.
    contact = centre + out * 0.022 - far * 0.022
    along = unit(contact - elbow)
    flat = unit(out - along * float(out @ along))  # through the thickness of the hand
    wide = unit(np.cross(flat, along))
    wrist = contact - along * 0.085
    limb(look, wrist - along * 0.035, wrist + along * 0.012, 0.043, 0.038, round_)
    box(look, (wrist + contact) / 2, [0.026, 0.074, 0.084], [flat, wide, along], bevel=0.012)
    fingers = 4 if fine else 2
    for k in range(fingers):
        lift = (k - (fingers - 1) / 2) * 0.090 / fingers
        knuckle = contact + up * lift + along * 0.004
        # Round the far side of the rim, out of the sight of the driver.
        curl = [place(a, 0.028, lift) for a in np.linspace(0.5, 2.9, 7 if fine else 4)]
        path = [knuckle, *curl]
        if fine:
            # Back of the hand, one ridge to each finger.
            tube(look, [wrist + along * 0.012 + wide * lift * 0.55, knuckle], 0.0135, round_)
        tube(look, path, 0.0118 if fine else 0.023, round_)
        if fine:
            ball(look, knuckle, 0.0128, 6)
            ball(look, curl[-1], 0.0118, 6)
    # Thumb: from the side of the palm, over the face of the wheel, pointing up along the rim.
    thumb = [wrist + along * 0.028 + up * 0.030, place(-1.75, 0.036, 0.048), place(-2.7, 0.032, 0.066), place(-3.0, 0.030, 0.094)]
    tube(look, thumb, 0.0140 if fine else 0.022, round_)
    ball(look, thumb[-1], 0.0140, 6)
    if fine:
        box(meshes['helmet'], (wrist + contact) / 2 + flat * 0.020, [0.005, 0.014, 0.052], [flat, wide, along], bevel=0.002)
    return wrist


def boot(meshes, ankle, knee, fine):
    """Tall boot: grey foot with an orange sole, black shin with buckles."""
    ankle, knee = np.array(ankle, float), np.array(knee, float)
    parts = 12 if fine else 6
    top = ankle + (knee - ankle) * 0.62
    limb(meshes['black'], ankle, top, 0.066, 0.080, parts)
    toe = ankle + np.array([0, 0.17, -0.005])
    limb(meshes['boot'], ankle + [0, 0.01, -0.015], toe, 0.064, 0.050, parts)
    box(meshes['trim_orange'], (ankle + toe) / 2 + [0, 0.01, -0.070], [0.115, 0.27, 0.030], bevel=0.010)
    for share, look in ((0.14, 'trim_orange'), (0.34, 'boot'), (0.52, 'boot')):
        at = ankle + (knee - ankle) * share
        up = unit(knee - ankle)
        front = unit(np.cross([1.0, 0, 0], up))
        front *= 1 if front[2] + front[1] > 0 else -1
        box(meshes[look], at + front * 0.070, [0.110, 0.018, 0.030], [[1.0, 0, 0], front, up], bevel=0.006)
    ring = [top - unit(knee - ankle) * 0.030, top]
    limb(meshes['trim_orange'], ring[0], ring[1], 0.081, 0.083, parts)


def build_pilot(meshes, fine=True):
    """Driver in the left seat, hands on the wheel: black and yellow overalls, to be seen through the frame."""
    parts = 16 if fine else 8
    suit, stripe = meshes['suit'], meshes['amber']
    x = DRIVER
    # Trunk, as rings from the hips to the shoulders: (z, half width, front, back, l).
    rings = ((0.75, 0.155, 0.12, 0.11, -0.27), (0.90, 0.145, 0.11, 0.10, -0.33), (1.10, 0.180, 0.13, 0.11, -0.39),
             (1.24, 0.220, 0.12, 0.11, -0.43), (1.32, 0.185, 0.095, 0.09, -0.44), (1.37, 0.070, 0.06, 0.06, -0.43))
    middle = [x, -0.37, 1.05]
    # Black in front and behind, yellow down the sides.
    edge = 0.20 * math.pi
    for look, turns in ((stripe, (-edge, edge)), (suit, (edge, math.pi - edge)), (stripe, (math.pi - edge, math.pi + edge)),
                        (suit, (math.pi + edge, 2 * math.pi - edge))):
        ring_loft(look, rings, x, max(3, round(parts * (turns[1] - turns[0]) / (2 * math.pi))), middle, turns)
    ring_loft(suit, ((0.70, 0.02, 0.02, 0.02, -0.26), (0.75, 0.155, 0.12, 0.11, -0.27)), x, parts, middle)
    limb(suit, (x, -0.43, 1.34), (x, -0.41, 1.42), 0.068, 0.062, parts)
    for s in (1, -1):
        shoulder, elbow = np.array([x + s * 0.205, -0.43, 1.265]), np.array([x + s * 0.255, -0.16, 1.095])
        wrist = glove(meshes, s, elbow, fine)
        limb(suit, shoulder, elbow, 0.076, 0.056, parts)
        limb(suit, elbow, wrist, 0.056, 0.042, parts)
        aside = np.array([s * 1.0, 0, 0])
        tube(stripe, [shoulder + aside * 0.062 + [0, 0, 0.028], elbow + aside * 0.046, elbow + (wrist - elbow) * 0.82 + aside * 0.034], 0.022, 6)
        hip, knee, ankle = np.array([x + s * 0.09, -0.24, 0.76]), np.array([x + s * 0.125, 0.14, 0.93]), np.array([x + s * 0.11, 0.46, 0.66])
        limb(suit, hip, knee, 0.094, 0.068, parts)
        limb(suit, knee, ankle, 0.068, 0.052, parts)
        tube(stripe, [hip + aside * 0.078, knee + aside * 0.056, ankle + aside * 0.043], 0.022, 6)
        boot(meshes, ankle, knee, fine)
        # Harness over the shoulders.
        tube(meshes['belt'], [(x + s * 0.09, -0.48, 1.37), (x + s * 0.10, -0.31, 1.31), (x + s * 0.07, -0.245, 1.08),
                             (x + s * 0.06, -0.165, 0.84)], 0.020, 5)
    helmet(meshes, x, fine)


def build_wheel(meshes):
    """Mud tyre with deep lugs and a yellow rim with six windows; outer face towards +x."""
    origin, light = np.zeros(3), Detail.scale > 1
    angles = np.linspace(0, 2 * np.pi, 21 if light else 37)[:-1]
    rim = 0.255
    tread = 0.445 if light else 0.415
    revolve(meshes['rubber'], origin, AXIS_X, [(rim, -0.13), (0.285, -0.15), (0.36, -0.16), (0.405, -0.145), (tread, -0.12), (tread, 0.12),
                                              (0.405, 0.145), (0.36, 0.16), (0.285, 0.15), (rim, 0.13)], angles)
    for k in range(0 if light else 17):
        for side in (-1, 1):
            a = (k + (0.5 if side > 0 else 0)) * 2 * np.pi / 17
            radial = np.array([0, math.cos(a), math.sin(a)])
            around = np.array([0, -math.sin(a), math.cos(a)])
            # Lugs in the shape of a chevron that reach over the shoulder.
            lean = unit(around + side * 0.45 * AXIS_X)
            across = unit(AXIS_X - side * 0.45 * around)
            block(meshes['rubber'], radial * 0.428 + AXIS_X * side * 0.064, [0.150, 0.066, 0.046], [across, lean, radial])
            block(meshes['rubber'], radial * 0.385 + AXIS_X * side * 0.158, [0.040, 0.060, 0.030], [AXIS_X, around, radial])
    revolve(meshes['rim'], origin, AXIS_X, [(0.245, 0.12), (0.262, 0.135), (0.262, 0.148), (0.238, 0.150), (0.228, 0.128)], angles)
    revolve(meshes['black'], origin, AXIS_X, [(0.240, -0.12), (0.225, -0.05), (0.225, 0.11)], angles, inward=True)
    revolve(meshes['rim'], origin, AXIS_X, [(0.232, 0.105), (0.205, 0.112), (0.190, 0.108)], angles)
    revolve(meshes['rim'], origin, AXIS_X, [(0.105, 0.085), (0.085, 0.112), (0.060, 0.114)], angles)
    for k in range(6):
        a = k * math.pi / 3
        out = np.array([0, math.cos(a), math.sin(a)])
        across = np.array([0, -math.sin(a), math.cos(a)])
        box(meshes['rim'], out * 0.150 + AXIS_X * 0.098, [0.022, 0.075, 0.115], [AXIS_X, across, out], bevel=0.008)
    disc(meshes['black'], (0.075, 0, 0), AXIS_X, 0.085, 0.045)
    disc(meshes['caliper'], (0.12, 0, 0), AXIS_X, 0.038, 0.03)
    for k in range(0 if light else 6):
        a = (k + 0.5) * math.pi / 3
        disc(meshes['metal'], (0.12, 0.062 * math.cos(a), 0.062 * math.sin(a)), AXIS_X, 0.011, 0.014, 6)


def moving_parts():
    """Each part from its chassis end at the origin down to the hub at z = -length."""
    parts = {name: new_meshes() for name in MOVING}
    length = {name: math.dist(a, b) for name, (a, b) in LINKS.items()}

    spring = parts['spring']
    long = length['spring']
    disc(spring['metal'], (0, 0, -long), [0, 0, 1.0], 0.028, long * 0.55)
    disc(spring['black'], (0, 0, -long * 0.48), [0, 0, 1.0], 0.046, long * 0.48)
    turns = 8
    t = np.linspace(0, 1, turns * 14)
    coil = np.stack([0.068 * np.cos(2 * np.pi * turns * t), 0.068 * np.sin(2 * np.pi * turns * t), -long * (0.06 + 0.88 * t)], axis=1)
    tube(spring['caliper'], coil, 0.014, 5)
    for z in (0.0, -long):
        disc(spring['metal'], (-0.045, 0, z), AXIS_X, 0.034, 0.09)

    arm = parts['arm']
    long = length['arm']
    for side in (1, -1):
        tube(arm['black'], [(side * 0.0, side * 0.20, 0), (0, side * 0.045, -long)], 0.03, 8)
    tube(arm['black'], [(0, 0.13, -long * 0.42), (0, -0.13, -long * 0.42)], 0.022, 8)
    disc(arm['metal'], (0, -0.05, -long), [0, 1.0, 0], 0.04, 0.10)

    shaft = parts['shaft']
    long = length['shaft']
    tube(shaft['metal'], [(0, 0, 0), (0, 0, -long)], 0.028, 8)
    for z in (-0.02, -long + 0.09):
        disc(shaft['black'], (0, 0, z - 0.07), [0, 0, 1.0], 0.055, 0.07)

    for end in ('front', 'rear'):
        hub = parts[f'hub_{end}']
        box(hub['black'], [-0.15, 0, -0.04], [0.07, 0.11, 0.30], bevel=0.02)
        disc(hub['metal'], (-0.13, 0, 0), AXIS_X, 0.175, 0.022, 24)
        disc(hub['black'], (-0.108, 0, 0), AXIS_X, 0.07, 0.11)
        side = -1 if end == 'front' else 1
        box(hub['caliper'], [-0.119, side * 0.145, 0.02], [0.07, 0.075, 0.14], bevel=0.02)
    return parts


def build(level):
    """Body and moving parts. Level 1 is for the distance."""
    Detail.scale = 1 if level == 0 else 3
    body = new_meshes()
    frame(body)
    panels(body)
    mechanics(body)
    lights(body)
    if level:
        build_pilot(body, False)
    wheel = new_meshes()
    build_wheel(wheel)
    return body, wheel
