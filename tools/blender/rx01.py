"""Shape of the RX-01, an original two door rally hatch. See surface.py for the coordinates."""

import copy
import math

import numpy as np

import sticker
import tiziu
from interior import extrude, loft
from surface import Body, Detail, Mesh, Outline, panel, resample, rounded, smoothstep, unit
from tiziu import block, box, revolve, seal, tube, walk

FRONT, REAR = 1.275, -1.275  # axles
WHEEL_RADIUS = AXLE_HEIGHT = 0.325
ARCH = 0.405
TRACK = 1.60
SILL = 0.262
CUT = 0.70  # front edge of the door
STICKER_SCALE = 0.00047

# Parts of the car that the player sees from outside, each one an object of its own.
COMPONENTS = ('Body', 'Hood', 'FrontBumper', 'RearBumper', 'FrontLights', 'RearLights', 'Windows', 'Mirrors', 'Spoiler')
# The middle of the car, its left side (mirrored later) and what is built on both sides.
ZONES = ('center', 'left', 'trim')
MATERIALS = ('paint', 'plate', 'banner', 'black', 'plastic', 'glass', 'lens', 'reverse', 'red', 'amber', 'metal', 'rubber', 'rim', 'caliper',
             'flap', 'cloth', 'lining', 'carpet', 'cage', 'belt', 'button', 'carbon', 'led', 'sticker', 'screen')
MOVING = ('hub_front', 'hub_rear', *tiziu.LINKS)


def side_profile():
    return rounded(
        [
            (1.76, 0.245, 0.03), (1.905, 0.32, 0.06), (1.945, 0.52, 0.25), (1.90, 0.775, 0.07), (1.45, 0.930, 0.8),
            (1.02, 1.005, 0.10), (0.12, 1.455, 0.20), (-0.45, 1.505, 1.6), (-1.15, 1.475, 1.4), (-1.50, 1.425, 0.06),
            (-1.80, 1.02, 0.10), (-1.875, 0.72, 0.4), (-1.855, 0.40, 0.10), (-1.76, 0.265, 0.03),
        ],
        spacing=0.02 / Detail.scale,
    )


def waist(l):
    """Crease that climbs towards the tail."""
    return 0.835 + 0.045 * smoothstep(1.4, -1.6, l)


def half_width(l, z):
    l, z = np.asarray(l, float), np.asarray(z, float)
    lower = 0.815 - 0.16 * np.maximum(0, 0.66 - z) ** 2 - 0.35 * np.maximum(0, 0.36 - z)
    line = waist(l)
    step = 0.018 * smoothstep(line - 0.006, line + 0.03, z) * smoothstep(1.35, 0.9, l) * smoothstep(-1.80, -1.45, l)
    # Hollow along the lower half of the door.
    hollow = 0.022 * smoothstep(0.40, 0.56, z) * smoothstep(0.78, 0.60, z) * smoothstep(0.85, 0.55, l) * smoothstep(-0.75, -0.45, l)
    above = np.maximum(0, z - 0.965)
    glass = 0.36 * above + 0.14 * above**2 + 0.045 * smoothstep(0.2, -1.6, l) * smoothstep(0.97, 1.3, z)
    ends = 0.085 * np.maximum(0, (l - 1.0) / 0.92) ** 2 + 0.055 * np.maximum(0, (-l - 1.05) / 0.82) ** 2
    result = lower - step - hollow - glass - ends
    # Wide arches with a flat face and a clear edge.
    for axle in (FRONT, REAR):
        distance = np.hypot(l - axle, z - AXLE_HEIGHT)
        flare = smoothstep(0.575, 0.485, distance) * smoothstep(0.98, 0.76, z)
        flare = flare * smoothstep(1.86, 1.66, l) * smoothstep(-1.82, -1.62, l) * (0.55 + 0.45 * smoothstep(0.24, 0.40, z))
        result = result + flare * (0.912 - result) * 0.96
    return result


def corner_radius(l, z):
    return 0.045 + 0.035 * (smoothstep(1.5, 1.85, l) + smoothstep(-1.5, -1.8, l)) + 0.008 * smoothstep(1.0, 1.25, z)


def crown(l, z):
    return 0.034 * smoothstep(0.62, 0.95, z)


def sweep(l, z):
    front = 0.15 * smoothstep(1.35, 1.88, l)
    screen = 0.05 * smoothstep(1.0, 1.1, z) * smoothstep(-0.2, 0.4, l)
    return front + screen - 0.075 * smoothstep(-1.15, -1.8, l)


class Raised(Body):
    """The body with the air duct that rises from the bonnet."""

    def value(self, p):
        l, x = p[:, 1], np.abs(p[:, 0])
        duct = 0.036 * smoothstep(1.645, 1.565, l) * smoothstep(1.18, 1.50, l) * smoothstep(0.25, 0.165, x) * (p[:, 2] > 0.8)
        return super().value(p) - duct


def window_outlines(body):
    """Edges of windscreen and rear window (in u, x), door window and quarter window (in l, z)."""
    mark = body.mark
    edge = lambda u: float(body.seam(np.array([u]))[0][0])

    def pane(u0, u1, margin):
        a, b = edge(u0) - margin, edge(u1) - margin
        return rounded([(u0, -a, 0.05), (u1, -b, 0.06), (u1, b, 0.06), (u0, a, 0.05)])

    window = rounded([(0.505, 1.015, 0.02), (0.10, 1.305, 0.06), (-0.25, 1.362, 0.4), (-0.50, 1.366, 0.03), (-0.545, 1.005, 0.03)])
    quarter = rounded([(-0.675, 1.012, 0.03), (-0.63, 1.360, 0.03), (-1.12, 1.340, 0.07), (-1.37, 1.085, 0.05), (-1.33, 1.03, 0.03)])
    return pane(mark(0.965, 1.032), mark(0.16, 1.435), 0.032), pane(mark(-1.545, 1.365), mark(-1.755, 1.08), 0.09), window, quarter


def flank_points():
    """Places on the side that need triangles: the crease, the hollow and the flared arches."""
    along = np.linspace(-1.85, 1.85, int(44 / Detail.scale) + 1)
    result = [np.stack([along, waist(along) + d], axis=1) for d in (-0.012, 0.006, 0.030)]
    angles = np.linspace(-0.25, math.pi + 0.25, int(33 / min(Detail.scale, 1.7)) + 1)
    for axle in (FRONT, REAR):
        for r in (0.44, 0.48, 0.505, 0.53, 0.555, 0.58)[:: 1 if Detail.scale == 1 else 2]:
            ring = np.stack([axle + r * np.cos(angles), AXLE_HEIGHT + r * np.sin(angles)], axis=1)
            result.append(ring[ring[:, 1] < 0.90])
    return np.concatenate(result)


def arc(axle, a, b, parts=25):
    count = max(4, int(parts * abs(b - a) / math.pi / Detail.scale) + 2)
    return np.array([(axle + ARCH * math.cos(t), AXLE_HEIGHT + ARCH * math.sin(t)) for t in np.linspace(a, b, count)])


def quad(u0, u1, w0, w1=None, radius=0.015):
    """Shape symmetrical about the middle of the car, w0 wide at u0 and w1 at u1."""
    w1 = w0 if w1 is None else w1
    return rounded([(u0, -w0, radius), (u1, -w1, radius), (u1, w1, radius), (u0, w0, radius)])


def both(corners, spacing=0.05):
    """The same shape on the left and on the right."""
    return [rounded([(c[0], s * c[1], *c[2:]) for c in corners], spacing) for s in (1, -1)]


def build_shell(parts):
    """Every panel cut from the surface of the body."""
    body = Body(side_profile(), half_width, corner_radius, crown, sweep)
    mark, normal = body.mark, body.gradient
    top, side = dict(lift=body.top, normal=normal), dict(lift=body.side, normal=normal)

    # ---- The edge between top and side, shared by the panels on both.
    u_start, u_end = mark(1.80, 0.265), mark(-1.80, 0.285)
    u_nose, u_tail = mark(1.905, 0.745), mark(-1.87, 0.70)
    u = body.stations(u_start, u_end, step=0.05, angle=0.17)
    near = np.min(np.abs(u[:, None] - [u_nose, u_tail]), axis=1) < 0.012 * Detail.scale
    near[[0, -1]] = False
    u = np.sort(np.concatenate([u[~near], [u_nose, u_tail]]))
    seam_x, seam_p = body.seam(u)
    seam_side = seam_p[:, 1:]
    i_nose, i_tail = int(np.argmin(np.abs(u - u_nose))), int(np.argmin(np.abs(u - u_tail)))
    edge = lambda at: np.interp(at, u, seam_x)

    def slab(i0, i1):
        """Outline across the whole car between two places of the edge."""
        left = np.stack([u[i0 : i1 + 1], seam_x[i0 : i1 + 1]], axis=1)
        right = left[::-1] * [1, -1]
        end = resample(np.array([left[-1], right[0]]), 0.06, False)[1:]
        start = resample(np.array([right[-1], left[0]]), 0.06, False)[1:-1]
        flags = np.zeros(len(left) * 2 + len(end) - 1 + len(start), bool)
        flags[: len(left) - 1] = True
        k = len(left) - 1 + len(end)
        flags[k : k + len(left) - 1] = True
        return Outline(np.concatenate([left, end, right[1:], start]), flags)

    def beside(u0, u1, margin):
        at = body.stations(u0, u1)
        return np.stack([at, edge(at) - margin], axis=1)

    mirrored = lambda left: resample(np.concatenate([left, left[::-1] * [1, -1]]), 0.075)
    skin = dict(points=body.rows(u_start, u_end), backing='black')
    flank = dict(points=flank_points(), backing='black')
    lids, doors = {**skin, 'backing': None}, {**flank, 'backing': None}

    # ---- Front bumper: lamps, upper grille, large intake and brake ducts.
    m = lambda z: mark(1.94, z)
    bumper = parts['FrontBumper']['center']
    lamps = both([(m(0.612), 0.40, 0.015), (m(0.655), 0.365, 0.02), (m(0.722), 0.45, 0.03), (m(0.732), 0.665, 0.03), (m(0.622), 0.670, 0.03)])
    grille = quad(m(0.640), m(0.700), 0.315, 0.345, 0.02)
    intake = quad(m(0.345), m(0.560), 0.50, 0.40, 0.045)
    ducts = both([(m(0.350), 0.575, 0.02), (m(0.535), 0.525, 0.02), (m(0.545), 0.655, 0.03), (m(0.365), 0.665, 0.03)])
    panel(bumper, 'paint', outline=slab(0, i_nose), holes=[*lamps, grille, intake, *ducts], **skin, **top)
    for opening, bars in ((grille, 2), (intake, 6), *((d, 3) for d in ducts)):
        louvres(bumper, top, opening, bars)
    head_lamps(parts['FrontLights']['center'], top, lamps)

    # ---- Bonnet with a raised duct, cowl, windows, roof and tailgate.
    windscreen, rear_glass, window, quarter = window_outlines(body)
    bonnet = mirrored(beside(u_nose + 0.022, mark(1.075, 0.996), 0.03))
    scuttle = mirrored(beside(mark(1.068, 0.998), mark(0.985, 1.022), 0.03))
    lid0, lid1, belt = mark(-1.515, 1.405), u_tail - 0.018, mark(-1.80, 1.03)
    upper = beside(lid0, belt, 0.042)
    lid_left = rounded(
        [(lid0, 0.0), (lid0, upper[0, 1], 0.05), *[tuple(p) for p in upper[1:-1]], (belt, upper[-1, 1], 0.03),
         (belt + 0.03, 0.43, 0.03), (lid1, 0.41, 0.03), (lid1, 0.0)], closed=False)
    lid = np.concatenate([lid_left, (lid_left[::-1] * [1, -1])[1:-1]])
    t = lambda z: mark(-1.87, z)
    tails = both([(t(0.985), 0.465, 0.015), (t(0.965), 0.700, 0.03), (t(0.760), 0.690, 0.03), (t(0.800), 0.610, 0.03), (t(0.885), 0.455, 0.02)])
    shell = parts['Body']['center']
    panel(shell, 'paint', outline=slab(i_nose, i_tail), holes=[bonnet, scuttle, windscreen, lid, *tails], **skin, **top)
    vents = both([(mark(1.42, 0.938), 0.235, 0.02), (mark(1.22, 0.973), 0.285, 0.02), (mark(1.20, 0.976), 0.51, 0.03), (mark(1.37, 0.945), 0.45, 0.03)])
    scoop_u0, scoop_u1 = mark(1.62, 0.876), mark(1.40, 0.940)
    mouth = quad(scoop_u0, scoop_u0 + 0.05, 0.145, 0.15, 0.012)
    hood = parts['Hood']['center']
    raised = copy.copy(body)
    raised.__class__ = Raised
    over = dict(lift=raised.top, normal=raised.gradient)
    ramp = np.stack(np.meshgrid(np.linspace(scoop_u0 - 0.02, scoop_u1 + 0.25, 14), np.linspace(-0.25, 0.25, 15), indexing='ij'), -1).reshape(-1, 2)
    panel(hood, 'paint', outline=bonnet, holes=[*vents, mouth], points=np.concatenate([skin['points'], ramp]) if Detail.scale == 1 else ramp[::3], **over)
    louvres(hood, over, mouth, 1)
    for vent in vents:
        louvres(hood, top, vent, 4)
    panel(shell, 'plastic', outline=scuttle, offset=-0.004, gap=0.001, **top)
    panel(shell, 'paint', outline=lid, holes=[rear_glass], **lids, **top)
    glass = parts['Windows']['center']
    seal(glass, top, windscreen, 0.016)
    seal(glass, top, rear_glass, 0.014)
    # Banner across the top of the windscreen, and the sticker of the game on the rear window.
    b0, b1 = windscreen[:, 0].max() - 0.115, windscreen[:, 0].max() - 0.017
    panel(glass, 'banner', outline=quad(b0, b1, edge(b0) - 0.052, edge(b1) - 0.052, 0.02), offset=-0.0025, gap=0, bevel=0, depth=0.0005, **top)
    middle = (rear_glass[:, 0].min() + rear_glass[:, 0].max()) / 2
    panel(glass, 'sticker', outline=sticker.outline(middle, STICKER_SCALE), offset=-0.0025, gap=0, bevel=0, depth=0.0005, spacing=0.12, **top)
    tail_lamps(parts['RearLights']['center'], top, tails)

    # ---- Rear bumper with the opening of the diffuser and the plate.
    rear = parts['RearBumper']['center']
    low = quad(t(0.300), t(0.445), 0.52, 0.42, 0.03)
    recess = quad(t(0.520), t(0.640), 0.19, 0.19, 0.015)
    panel(rear, 'paint', outline=slab(i_tail, len(u) - 1), holes=[low, recess], **skin, **top)
    for hole in (low, recess):
        panel(rear, 'black', outline=Outline(hole).inset(-0.004), offset=-0.05, gap=0, bevel=0, depth=0.051, **top)
    panel(rear, 'plate', outline=quad(t(0.533), t(0.628), 0.155, 0.155, 0.006), offset=-0.030, gap=0, depth=0.015, **top)

    build_side(parts, body, side, seam_side, i_nose, i_tail, flank, doors, window, quarter)
    return body, edge


def span(outline, u):
    """Limits in x of an outline at a distance along the profile."""
    a, b = outline, np.roll(outline, -1, axis=0)
    cross = (a[:, 0] > u) != (b[:, 0] > u)
    x = a[cross, 1] + (u - a[cross, 0]) / (b[cross, 0] - a[cross, 0]) * (b[cross, 1] - a[cross, 1])
    return x.min(), x.max()


def louvres(meshes, domain, opening, bars):
    """Dark recess with a rim and horizontal blades."""
    ring = Outline(opening)
    panel(meshes, 'plastic', outline=ring, holes=[ring.inset(0.007)], offset=0.002, gap=0.001, depth=0.045, **domain)
    panel(meshes, 'black', outline=ring.inset(0.004), offset=-0.042, gap=0, bevel=0, depth=0.043, **domain)
    u0, u1 = opening[:, 0].min(), opening[:, 0].max()
    for k in range(bars if Detail.scale == 1 else min(bars, 2)):
        u = u0 + (k + 0.5) / bars * (u1 - u0)
        a, b = span(opening, u)
        blade = rounded([(u - 0.005, a + 0.004), (u + 0.005, a + 0.004), (u + 0.005, b - 0.004), (u - 0.005, b - 0.004)], 0.06)
        panel(meshes, 'plastic', outline=blade, offset=-0.008, gap=0, bevel=0, depth=0.03, **domain)


def head_lamps(meshes, top, lamps):
    """Slim lamps: a light line along the lower edge and three LED modules."""
    for lamp in lamps:
        ring, s = Outline(lamp), np.sign(lamp[:, 1].mean())
        panel(meshes, 'plastic', outline=ring, holes=[ring.inset(0.006)], offset=-0.001, gap=0.001, bevel=0.002, depth=0.05, **top)
        panel(meshes, 'lens', outline=ring.inset(0.006), offset=-0.003, gap=0, bevel=0, depth=0.004, **top)
        panel(meshes, 'black', outline=ring.inset(0.004), offset=-0.045, gap=0, bevel=0, depth=0.047, **top)
        u0, u1 = lamp[:, 0].min(), lamp[:, 0].max()
        at = lambda share: u0 + share * (u1 - u0)
        line = rounded([(at(0.10), s * 0.418), (at(0.21), s * 0.405), (at(0.24), s * 0.655), (at(0.15), s * 0.655)], 0.04)
        panel(meshes, 'led', outline=line, offset=-0.018, gap=0, bevel=0, depth=0.02, **top)
        for x, low, high in ((0.462, 0.38, 0.72), (0.535, 0.40, 0.84), (0.608, 0.42, 0.88)):
            frame = rounded([(at(low), s * (x - 0.030), 0.008), (at(low), s * (x + 0.030), 0.008), (at(high), s * (x + 0.030), 0.008), (at(high), s * (x - 0.030), 0.008)], 0.03)
            panel(meshes, 'metal', outline=frame, offset=-0.024, gap=0, bevel=0.003, depth=0.02, **top)
            panel(meshes, 'led', outline=Outline(frame).inset(0.009), offset=-0.021, gap=0, bevel=0, depth=0.004, **top)


def tail_lamps(meshes, top, lamps):
    for lamp in lamps:
        ring, s = Outline(lamp), np.sign(lamp[:, 1].mean())
        panel(meshes, 'plastic', outline=ring, offset=-0.006, gap=0.001, **top)
        u0, u1 = lamp[:, 0].min(), lamp[:, 0].max()
        at = lambda share: u0 + share * (u1 - u0)
        shapes = {
            'red': [[(0.05, 0.480), (0.15, 0.675), (0.30, 0.685), (0.30, 0.480)], [(0.34, 0.625), (0.34, 0.685), (0.86, 0.680), (0.80, 0.635)]],
            'amber': [[(0.36, 0.545), (0.36, 0.610), (0.62, 0.615), (0.56, 0.560)]],
            'reverse': [[(0.35, 0.480), (0.35, 0.530), (0.50, 0.545), (0.44, 0.480)]],
        }
        for material, group in shapes.items():
            for shape in group:
                part = rounded([(at(a), s * x, 0.006) for a, x in shape], 0.03)
                panel(meshes, material, outline=part, offset=0.002, gap=0, bevel=0.003, depth=0.012, **top)


def build_side(parts, body, side, seam_side, i_nose, i_tail, flank, doors, window, quarter):
    """Left side: bumpers, wing, door and the frame from the sill to the roof."""
    foot, corner = math.asin((SILL - AXLE_HEIGHT) / ARCH), 0.62
    line = lambda *points: resample(np.array(points), 0.07, False)[1:]
    split = i_nose + int(np.argmin(np.abs(seam_side[i_nose : len(seam_side) // 2, 0] - CUT - 0.02)))

    def cut(meshes, chain, rest, holes=(), look=flank):
        outline = np.concatenate([chain, *rest])
        if np.linalg.norm(outline[-1] - outline[0]) < 1e-9:
            outline = outline[:-1]
        flags = np.zeros(len(outline), bool)
        flags[: len(chain) - 1] = True
        panel(meshes, 'paint', outline=Outline(outline, flags), holes=holes, **look, **side)

    chain = seam_side[: i_nose + 1]
    front = arc(FRONT, corner, foot)
    cut(parts['FrontBumper']['left'], chain, [line(chain[-1], front[0]), front[1:], line(front[-1], (1.735, SILL), chain[0])])

    chain = seam_side[i_nose : split + 1]
    rear_edge = arc(FRONT, math.pi - foot, corner)
    shell = parts['Body']['left']
    cut(shell, chain, [line(chain[-1], (CUT, 0.955), (CUT, SILL), rear_edge[0]), rear_edge[1:], line(rear_edge[-1], chain[0])])

    door = rounded(
        [(CUT, 0.360, 0.008), (CUT, 0.965, 0.02), (0.655, 1.030, 0.03), (0.12, 1.358, 0.10), (-0.28, 1.414, 0.5),
         (-0.55, 1.418, 0.035), (-0.60, 1.00, 0.05), (-0.605, 0.68, 0.05), (-0.575, 0.360, 0.05)])
    trim = rounded([(0.620, 1.016, 0.01), (0.535, 1.070, 0.008), (0.535, 1.016, 0.008)], 0.02)
    chain = seam_side[split : i_tail + 1]
    start = int(np.argmin(np.hypot(door[:, 0] - (CUT - 0.05), door[:, 1] - 0.360)))
    end = int(np.argmin(np.hypot(door[:, 0] - 0.67, door[:, 1] - 1.008)))
    path = walk(door, start, end, avoid=(CUT, 0.65))
    behind = arc(REAR, math.pi - corner, foot)
    cut(shell, chain, [line(chain[-1], behind[0]), behind[1:], line(behind[-1], (CUT, SILL), (CUT, 0.358), path[0]), path[1:],
                       line(path[-1], (CUT, 0.965), chain[0])], [quarter])
    panel(shell, 'paint', outline=door, holes=[window, trim], **doors, **side)
    panel(shell, 'plastic', outline=trim, offset=-0.003, gap=0.0005, **side)
    seal(parts['Windows']['left'], side, window, 0.012)
    seal(parts['Windows']['left'], side, quarter, 0.014)

    chain = seam_side[i_tail:]
    last = arc(REAR, math.pi - foot, math.pi - corner)
    cut(parts['RearBumper']['left'], chain, [line(chain[-1], (-1.735, SILL), last[0]), last[1:], line(last[-1], chain[0])])


def blade(mesh, body, u, reach, z0, z1, width):
    """Flat lip that follows the plan of the nose or the tail."""
    x = np.linspace(-width, width, 21 if Detail.scale == 1 else 9)
    l = body.top(np.stack([np.full(len(x), u), x], axis=1))[:, 1]
    end = np.sign(l[len(x) // 2])
    row = lambda depth, z: np.stack([x, l + end * depth, np.full(len(x), z)], axis=1)
    rows = [row(-0.10, z1), row(reach, z1), row(reach, z0), row(-0.10, z0)]
    middle = [0, l.mean() - end * 0.02, (z0 + z1) / 2]
    loft(mesh, rows[:2], away=[0, l.mean(), z0 - 1])
    loft(mesh, rows[1:3], away=[0, 0, middle[2]])
    loft(mesh, rows[2:], away=[0, l.mean(), z1 + 1])


def build_trim(parts, body):
    """Everything that stands on the body or hangs below it."""
    light = Detail.scale > 1
    zone = lambda name: parts[name]['trim']
    shell = zone('Body')
    mark = body.mark
    blade(zone('FrontBumper')['carbon'], body, mark(1.905, 0.32), 0.012, 0.252, 0.272, 0.60)
    # Diffuser: sloping floor with upright fins.
    rear = zone('RearBumper')
    low, high = [(-0.50, -1.50, 0.235), (0.50, -1.50, 0.235)], [(-0.44, -1.86, 0.335), (0.44, -1.86, 0.335)]
    loft(rear['carbon'], [low, high], away=[0, -1.6, 2])
    loft(rear['carbon'], [low, high], toward=[0, -1.6, 2])
    for x in (-0.34, -0.17, 0.0, 0.17, 0.34):
        extrude(rear['carbon'], [(-1.52, 0.225), (-1.52, 0.25), (-1.87, 0.40), (-1.90, 0.345), (-1.88, 0.225)], x - 0.004, x + 0.004)

    for sign in (1, -1):
        lift, normal = tiziu.mirror_lift(body.side, sign), tiziu.mirror_normal(body.gradient, sign)
        on = dict(lift=lift, normal=normal)
        a, b = REAR + ARCH + 0.004, FRONT - ARCH - 0.004
        places = np.stack(np.meshgrid(np.linspace(a, b, 40), [0.262, 0.285, 0.31]), -1).reshape(-1, 2)
        skirt = rounded([(a, 0.243, 0.01), (b, 0.243, 0.01), (b - 0.03, 0.325, 0.015), (a + 0.03, 0.325, 0.015)])
        panel(shell, 'carbon', outline=skirt, offset=0.026, gap=0, bevel=0.007, depth=0.05, points=places, **on)
        # Outlet of the front arch, handle and side repeater.
        slot = rounded([(0.735, 0.58, 0.012), (0.735, 0.77, 0.012), (0.785, 0.80, 0.012), (0.785, 0.61, 0.012)], 0.03)
        panel(shell, 'plastic', outline=slot, offset=0.004, gap=0, bevel=0.003, depth=0.01, **on)
        if not light:
            for k in range(4):
                z = 0.625 + 0.043 * k
                gill = rounded([(0.742, z), (0.778, z + 0.022), (0.778, z + 0.034), (0.742, z + 0.012)], 0.05)
                panel(shell, 'black', outline=gill, offset=0.005, gap=0, bevel=0, depth=0.002, **on)
        handle = rounded([(-0.535, 0.862, 0.012), (-0.395, 0.862, 0.012), (-0.395, 0.900, 0.012), (-0.535, 0.900, 0.012)], 0.03)
        panel(shell, 'black', outline=handle, offset=0.002, gap=0, bevel=0.002, depth=0.01, **on)
        pull = rounded([(-0.525, 0.876, 0.007), (-0.405, 0.876, 0.007), (-0.405, 0.894, 0.007), (-0.525, 0.894, 0.007)], 0.03)
        panel(shell, 'plastic', outline=pull, offset=0.015, gap=0, bevel=0.004, depth=0.02, **on)
        for axle in (FRONT, REAR):
            tiziu.liner(shell, body, axle, sign, ARCH, AXLE_HEIGHT, 0.25, 0.48)
            box(shell['flap'], [sign * 0.755, axle - ARCH - 0.014, 0.235], [0.22, 0.007, 0.29],
                axes=[[1, 0, 0], [0, 1, 0.06], [0, -0.06, 1]], bevel=0.002)
        tiziu.mirror(zone('Mirrors'), sign, (0.915, 0.575, 1.085), 'blue')

    def slab(x0, x1, l0, l1, z=0.25):
        shell['black'].add([(x0, l0, z), (x1, l0, z), (x1, l1, z), (x0, l1, z)], np.tile([0, 0, -1.0], (4, 1)), [(0, 1, 2), (0, 2, 3)])
    slab(-0.49, 0.49, -1.52, 1.76)
    for s in (1, -1):
        slab(s * 0.49, s * 0.76, REAR + ARCH - 0.02, FRONT - ARCH + 0.02)
    build_spoiler(zone('Spoiler'))
    details(parts, body, light)


def build_spoiler(meshes):
    """Rear wing: two planes between end plates, on two uprights."""
    def plane(material, l, z, chord, thick, tilt, width):
        t = np.linspace(0, 2 * np.pi, 21 if Detail.scale == 1 else 9)
        a, b = (np.cos(t) + 1) / 2, np.sin(t) * (0.35 + 0.65 * np.sqrt((np.cos(t) + 1) / 2))
        along, up = -(1 - a) * chord, b * thick / 2 - 0.02 * np.sin(np.pi * a)
        c, s = math.cos(tilt), math.sin(tilt)
        ring = np.stack([l + along * c, z + up - along * s], axis=1)
        rows = [np.column_stack([np.full(len(t), x), ring]) for x in np.linspace(-width, width, 5)]
        loft(meshes[material], rows, away=[0, *ring.mean(axis=0)])
    plane('carbon', -1.50, 1.575, 0.28, 0.034, 0.16, 0.695)
    plane('blue', -1.60, 1.485, 0.16, 0.020, 0.10, 0.695)
    for s in (1, -1):
        plate = rounded([(-1.45, 1.49, 0.04), (-1.48, 1.605, 0.04), (-1.80, 1.655, 0.03), (-1.82, 1.455, 0.05)], 0.2)
        extrude(meshes['blue'], plate, s * 0.701 - 0.006, s * 0.701 + 0.006)
        extrude(meshes['carbon'], [(-1.24, 1.455), (-1.55, 1.572), (-1.68, 1.585), (-1.53, 1.36)], s * 0.32 - 0.007, s * 0.32 + 0.007)


def details(parts, body, light):
    shell, mark = parts['Body']['trim'], body.mark
    # Roof scoop with its dark mouth.
    u0, u1 = mark(0.02, 1.47), mark(-0.46, 1.505)
    low = rounded([(u0, -0.19, 0.03), (u1, -0.13, 0.05), (u1, 0.13, 0.05), (u0, 0.19, 0.03)])
    rise = lambda points, o: body.top(points, o + 0.058 * smoothstep(u1 + 0.02, u0 + 0.06, points[:, 0]) + 0.004)
    panel(shell, 'blue', rise, body.gradient, low, gap=0, bevel=0.010, depth=0.07)
    front = body.top(np.array([[u0, 0.0]]), 0.03)[0]
    flat = lambda p, o: np.stack([p[:, 0], np.full(len(p), front[1] + 0.003 + o), p[:, 1]], axis=1)
    z = front[2] - 0.028
    mouth = rounded([(-0.155, z + 0.010, 0.006), (0.155, z + 0.010, 0.006), (0.155, z + 0.046, 0.008), (-0.155, z + 0.046, 0.008)], 0.05)
    panel(shell, 'black', flat, lambda p: np.tile([0, 1.0, 0], (len(p), 1)), mouth, gap=0, bevel=0.001, depth=0.003)
    if light:
        return
    # Wipers.
    for x0, x1 in ((0.46, -0.10), (-0.12, -0.64)):
        wiper = np.stack([mark(0.93, 1.05) + np.linspace(0.0, 0.05, 12), np.linspace(x0, x1, 12)], axis=1)
        tube(shell['black'], body.top(wiper, 0.008), 0.006, 6)
        arm = np.array([[mark(1.02, 1.005), x0 - 0.02], [mark(0.95, 1.04), (x0 + x1) / 2 + 0.05], [mark(0.93, 1.05) + 0.02, (x0 + x1) / 2]])
        tube(shell['black'], body.top(arm, 0.016), 0.007, 6)
    # Aerials.
    for x, l, tall in ((0.22, -0.95, 0.34), (-0.22, -0.95, 0.22)):
        foot = body.top(np.array([[mark(l, 1.485), x]]), 0.0)[0]
        tube(shell['black'], [foot, foot + [0, -0.01, 0.03]], 0.012, 8)
        tube(shell['black'], [foot + [0, -0.008, 0.02], foot + [0, -0.10, tall]], 0.0025, 5)
    round_ = np.linspace(0, 2 * np.pi, 17)[:-1]
    for s in (1, -1):
        pin = body.top(np.array([[mark(1.72, 0.84), s * 0.52]]), 0.0)[0]
        revolve(parts['Hood']['trim']['metal'], pin, body.gradient(pin[None])[0], [(0.022, 0.0), (0.022, 0.003), (0.008, 0.004), (0.008, 0.010), (0, 0.011)], round_)
    # Tow loops.
    for name, l, x in (('FrontBumper', 1.955, 0.40), ('RearBumper', -1.925, -0.52)):
        t = np.linspace(0, 2 * np.pi, 18)
        tube(parts[name]['trim']['caliper'], np.stack([np.full(18, x), l + 0.034 * np.cos(t), 0.325 + 0.034 * np.sin(t)], axis=1), 0.008, 6)
    # Guard under the engine and exhaust.
    guard = np.array([(1.80, 0.262), (1.68, 0.232), (1.30, 0.212), (0.70, 0.218)])
    for (l0, z0), (l1, z1) in zip(guard[:-1], guard[1:]):
        shell['metal'].add([(-0.44, l0, z0), (0.44, l0, z0), (0.44, l1, z1), (-0.44, l1, z1)],
                           np.tile(unit(np.array([0, z0 - z1, l1 - l0])), (4, 1)), [(0, 1, 2), (0, 2, 3)])
    pipe = np.array([(0.27, -1.40, 0.29), (0.27, -1.70, 0.33), (0.27, -1.90, 0.345)])
    tube(parts['RearBumper']['trim']['metal'], pipe, 0.036, 16)
    revolve(parts['RearBumper']['trim']['black'], pipe[-1] + [0, -0.002, 0], [0, -1.0, 0], [(0.031, 0.001), (0, 0.001)], round_)


def build_wheel(meshes):
    """Gravel tyre and a rim of ten spokes, centred on the origin with the outer face towards +x."""
    axis, origin, light = np.array([1.0, 0, 0]), np.zeros(3), Detail.scale > 1
    angles = np.linspace(0, 2 * np.pi, 21 if light else 33)[:-1]
    rim, tread = 0.200, 0.324 if light else 0.311
    revolve(meshes['rubber'], origin, axis, [(rim, -0.088), (0.212, -0.100), (0.255, -0.104), (0.295, -0.097), (tread, -0.082), (tread, 0.082), (0.295, 0.097), (0.255, 0.104), (0.212, 0.100), (rim, 0.088)], angles)
    pitches = 0 if light else 22
    for k in range(pitches):
        for x, width, long, shift, skew in ((-0.076, 0.036, 0.046, 0.0, 0.12), (-0.026, 0.040, 0.052, 0.5, 0.45), (0.026, 0.040, 0.052, 0.0, -0.45), (0.076, 0.036, 0.046, 0.5, -0.12)):
            a = (k + shift) * 2 * np.pi / pitches
            radial, around = np.array([0, math.cos(a), math.sin(a)]), np.array([0, -math.sin(a), math.cos(a)])
            block(meshes['rubber'], radial * (0.3145 if abs(x) < 0.05 else 0.312) + axis * x, [width, long * 1.06, 0.021],
                  [unit(axis - skew * around), unit(around + skew * axis), radial])
    revolve(meshes['rubber'], origin, axis, [(0.236, 0.1035), (0.240, 0.107), (0.254, 0.107), (0.258, 0.1035)], angles)
    revolve(meshes['rim'], origin, axis, [(0.194, -0.09), (0.184, -0.08), (0.176, -0.05), (0.176, 0.055), (0.188, 0.074), (0.194, 0.09)], angles, inward=True)
    revolve(meshes['flap'], origin, axis, [(0.210, 0.090), (0.210, 0.096), (0.204, 0.0975), (0.194, 0.094), (0.189, 0.080)], angles)
    revolve(meshes['rim'], origin, -axis, [(0.210, 0.090), (0.208, 0.097), (0.194, 0.090)], angles)

    dish = lambda r: 0.050 + 0.026 * smoothstep(0.17, 0.07, r) + 0.024 * smoothstep(0.150, 0.190, r) - 0.010 * smoothstep(0.045, 0.03, r)

    def lift(points, offset):
        return np.stack([dish(np.hypot(points[:, 0], points[:, 1])) + offset, points[:, 0], points[:, 1]], axis=1)

    def normal(p):
        r = np.maximum(np.hypot(p[:, 1], p[:, 2]), 1e-6)
        slope = (dish(r + 1e-3) - dish(r - 1e-3)) / 2e-3
        return unit(np.stack([np.ones(len(p)), -slope * p[:, 1] / r, -slope * p[:, 2] / r], axis=1))

    t = np.linspace(0, 2 * np.pi, 21 if light else 31)[:-1]
    holes = []
    for k in range(10):
        a = k * np.pi / 5
        turn = np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]])
        gap = np.array([(0.078, -0.010), (0.164, -0.040), (0.171, 0.0), (0.164, 0.040), (0.078, 0.010)]) @ turn
        holes.append(rounded([(*p, r) for p, r in zip(gap, (0.008, 0.012, 0.2, 0.012, 0.008))], 0.05))
    panel(meshes, 'rim', lift, normal, np.stack([0.191 * np.cos(t), 0.191 * np.sin(t)], axis=1), holes=holes, gap=0, bevel=0.003, depth=0.022, spacing=0.05)
    if light:
        return
    revolve(meshes['flap'], origin, axis, [(0.030, 0.055), (0.030, 0.076), (0.022, 0.086), (0, 0.088)], angles[::3])
    for k in range(5):
        a = (k + 0.5) * np.pi / 2.5
        revolve(meshes['metal'], np.array([0, 0.052 * math.cos(a), 0.052 * math.sin(a)]), axis, [(0.0105, 0.062), (0.0105, 0.084), (0.008, 0.088), (0, 0.088)], np.linspace(0, 2 * np.pi, 7)[:-1])


def new_meshes():
    return {m: Mesh() for m in (*MATERIALS, 'blue')}


def build(level):
    """The car by component and zone, and its moving parts. Level 1 is for the distance."""
    Detail.scale = 1.0 if level == 0 else 3.0
    parts = {name: {zone: new_meshes() for zone in ZONES} for name in COMPONENTS}
    body, _ = build_shell(parts)
    build_trim(parts, body)
    moving = {'wheel': new_meshes()}
    build_wheel(moving['wheel'])
    if level == 0:
        moving.update({name: new_meshes() for name in MOVING})
        tiziu.build_hub(moving['hub_front'], True, 1.18)
        tiziu.build_hub(moving['hub_rear'], False, 1.18)
        for name in tiziu.LINKS:
            tiziu.build_link(moving[name], name)
    return body, parts, moving
