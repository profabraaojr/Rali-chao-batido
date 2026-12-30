"""Paint of the RX-01: blue, with yellow and orange blades, black lines and a chequered flag."""

import numpy as np

import dials  # noqa: F401  adds the digits to the characters
from livery import SIDE_ROWS, SIZE, STROKES, TOP_ROWS, TOP_X, cover, enlarge, mix, text
from surface import smoothstep

SIDE_L, SIDE_Z = (-2.0, 2.0), (0.2, 1.5)
BLUE, NAVY = (0.02, 0.23, 0.66), (0.015, 0.09, 0.30)
YELLOW, ORANGE = (1.0, 0.80, 0.0), (0.93, 0.36, 0.03)
BLACK, WHITE = (0.025, 0.027, 0.032), (0.93, 0.94, 0.95)

STROKES.update({
    'R': (0.6, [((0, 0), (0, 1)), ((0, 1), (0.42, 1)), ((0.42, 1), (0.6, 0.84)), ((0.6, 0.84), (0.6, 0.62)), ((0.6, 0.62), (0.42, 0.46)), ((0.42, 0.46), (0, 0.46)), ((0.28, 0.46), (0.6, 0))]),
    'X': (0.65, [((0, 0), (0.65, 1)), ((0, 1), (0.65, 0))]),
    '-': (0.35, [((0, 0.48), (0.35, 0.48))]),
    'C': (0.6, [((0.6, 0.82), (0.42, 1)), ((0.42, 1), (0.18, 1)), ((0.18, 1), (0, 0.8)), ((0, 0.8), (0, 0.2)), ((0, 0.2), (0.18, 0)), ((0.18, 0), (0.42, 0)), ((0.42, 0), (0.6, 0.18))]),
    'H': (0.6, [((0, 0), (0, 1)), ((0.6, 0), (0.6, 1)), ((0, 0.5), (0.6, 0.5))]),
    'A': (0.66, [((0, 0), (0.33, 1)), ((0.33, 1), (0.66, 0)), ((0.13, 0.36), (0.53, 0.36))]),
    'O': (0.62, [((0, 0.2), (0, 0.8)), ((0, 0.8), (0.18, 1)), ((0.18, 1), (0.44, 1)), ((0.44, 1), (0.62, 0.8)), ((0.62, 0.8), (0.62, 0.2)), ((0.62, 0.2), (0.44, 0)), ((0.44, 0), (0.18, 0)), ((0.18, 0), (0, 0.2))]),
    'B': (0.58, [((0, 0), (0, 1)), ((0, 1), (0.4, 1)), ((0.4, 1), (0.54, 0.86)), ((0.54, 0.86), (0.54, 0.67)), ((0.54, 0.67), (0.4, 0.53)), ((0.4, 0.53), (0, 0.53)), ((0.4, 0.53), (0.58, 0.38)), ((0.58, 0.38), (0.58, 0.16)), ((0.58, 0.16), (0.42, 0)), ((0.42, 0), (0, 0))]),
    'D': (0.6, [((0, 0), (0, 1)), ((0, 1), (0.38, 1)), ((0.38, 1), (0.6, 0.78)), ((0.6, 0.78), (0.6, 0.22)), ((0.6, 0.22), (0.38, 0)), ((0.38, 0), (0, 0))]),
    'L': (0.5, [((0, 1), (0, 0)), ((0, 0), (0.5, 0))]),
    ' ': (0.25, []),
})
STROKES['Ã'] = (0.66, [*STROKES['A'][1], ((0.10, 1.20), (0.24, 1.32)), ((0.24, 1.32), (0.42, 1.20)), ((0.42, 1.20), (0.56, 1.32))])


def scheme(p):
    """Colours that depend only on the place, so that they meet across the panels."""
    x, l, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
    image = np.empty((*l.shape, 3))
    image[:] = BLUE
    # Blades that lean backwards, from the sill to the roof.
    t = l + 0.62 * z
    for limit, color in ((0.375, BLACK), (0.340, YELLOW), (0.030, ORANGE), (-0.075, BLACK), (-0.110, NAVY)):
        mix(image, color, cover(limit - t))
    # Chequered flag that dissolves towards the tail.
    a, b = np.floor(t / 0.062), np.floor((0.62 * l - z) / 0.062)
    flag = ((a + b) % 2 == 0) * smoothstep(-0.62, -0.13, t) * (t < -0.110) * (z < 1.22)
    mix(image, WHITE, 0.85 * flag)
    # Arrow on the nose, which continues on the wings.
    s = l + 0.42 * x
    for limit, color in ((1.665, BLACK), (1.690, ORANGE), (1.765, BLACK), (1.785, YELLOW)):
        mix(image, color, cover(s - limit))
    # Below the lamps the nose is blue again.
    low = cover(0.605 + 0.10 * (1.9 - l) - z) * (l > 1.3)
    mix(image, BLACK, cover(0.622 + 0.10 * (1.9 - l) - z) * cover(s - 1.785))
    mix(image, BLUE, low * cover(s - 1.785))
    mix(image, BLACK, cover(0.335 - z) * (np.abs(l) > 1.5))
    return image


def write(image, color, a, b, word, middle, height, weight, shadow=None):
    if shadow is not None:
        mix(image, shadow, text(a, b, word, (middle[0] + 0.045 * height, middle[1] - 0.05 * height), height, weight * 1.35))
    mix(image, color, text(a, b, word, middle, height, weight))


BANNER = ((1625, 500), (400, 60))
PLATE = ((1625, SIDE_ROWS + 500), (400, 124))
BANNER_SIZE = (1.0, 0.098)


def limits(body):
    """Part of the profile that the top of the texture covers: all but the floor."""
    return body.mark(1.80, 0.265) - 0.05, body.mark(-1.80, 0.285) + 0.05


def paint(body):
    image = np.empty((SIZE, SIZE, 3))
    l, z = np.meshgrid(np.linspace(*SIDE_L, SIZE), np.linspace(*SIDE_Z, SIDE_ROWS))
    side = scheme(np.stack([body.width(l, z), l, z], axis=-1))
    for k, sign in enumerate((1, -1)):
        part, a = side.copy(), -sign * l
        write(part, WHITE, a, z, 'RX-01', (-sign * 0.375, 0.735), 0.155, 0.24, BLACK)
        write(part, WHITE, a, z, 'RALI CHÃO BATIDO', (-sign * 0.365, 0.475), 0.040, 0.20)
        write(part, BLACK, a, z, '01', (sign * 0.235, 0.655), 0.190, 0.26)
        image[k * SIDE_ROWS : (k + 1) * SIDE_ROWS] = part
    for ((c, r), (w, h)), (wide, high), ground, ink, word, size in (
            (BANNER, BANNER_SIZE, BLACK, YELLOW, 'RALI CHÃO BATIDO', 0.050), (PLATE, (0.31, 0.096), WHITE, BLACK, 'RX-01', 0.055)):
        a, b = np.meshgrid(((np.arange(w) + 0.5) / w - 0.5) * wide, ((np.arange(h) + 0.5) / h - 0.5) * high)
        part = np.empty((h, w, 3))
        part[:] = ground
        mix(part, ink, text(a, b, word, (0, -0.004), size, 0.21, slant=0.1, softness=wide / w * 0.6))
        image[r : r + h, c : c + w] = part

    u0, u1 = limits(body)
    u, x = np.meshgrid(np.linspace(u0, u1, 240), np.linspace(-TOP_X, TOP_X, 24))
    point, _ = body.at(u.ravel())
    dl, dz = body._bend(point[:, 0], point[:, 1], np.abs(x.ravel()))
    places = np.stack([x.ravel(), point[:, 0] - dl, point[:, 1] - dz], axis=1)
    places = enlarge(places.reshape(24, 240, 3), TOP_ROWS, SIZE)
    top = scheme(places)
    # Read from behind: on the roof and under the rear window.
    a, l, z = -places[..., 0], places[..., 1], places[..., 2]
    roof = (z > 1.30) & (l < 0)
    layer = top.copy()
    write(layer, WHITE, a, l, 'RX-01', (0, -1.21), 0.19, 0.24, BLACK)
    top[roof] = layer[roof]
    tail = (l < -1.70) & (z < 1.05)
    layer = top.copy()
    write(layer, YELLOW, a, z, 'CHÃO BATIDO', (0, 0.885), 0.062, 0.22)
    top[tail] = layer[tail]
    image[2 * SIDE_ROWS :] = top
    return image


def flat(body, p):
    """Distance along the profile of places on top of the car."""
    bend = np.stack(body._bend(p[:, 1], p[:, 2], np.abs(p[:, 0])), axis=1)
    return body.along(p[:, 1:] + bend)


def top_uv(body, p):
    u0, u1 = limits(body)
    v = 2 * SIDE_ROWS + (p[:, 0] / TOP_X + 1) / 2 * (TOP_ROWS - 1) + 0.5
    return np.stack([(flat(body, p) - u0) / (u1 - u0), v / SIZE], axis=1)
