"""Paint of the Tiziu: one texture with both sides, the top seen flat, the plate and the badge.

The colours are a function of the place on the car, so the bands meet across the seams.
"""

import numpy as np

from surface import smoothstep

SIZE = 2048
SIDE_L, SIDE_Z = (-1.90, 1.90), (0.15, 1.40)
SIDE_ROWS = 672
TOP_ROWS = SIZE - 2 * SIDE_ROWS
TOP_X = 0.95

# sRGB. The tiziu is a small blue-black bird with a white patch under the wing.
BLUE, IVORY = (0.045, 0.115, 0.235), (0.90, 0.87, 0.79)
OCHRE, EARTH, INK = (0.86, 0.55, 0.13), (0.66, 0.25, 0.11), (0.05, 0.06, 0.08)

# Strokes of the characters, in a cell one unit high.
STROKES = {
    'T': (0.7, [((0, 1), (0.7, 1)), ((0.35, 1), (0.35, 0))]),
    'I': (0.0, [((0, 0), (0, 1))]),
    'Z': (0.65, [((0, 1), (0.65, 1)), ((0.65, 1), (0, 0)), ((0, 0), (0.65, 0))]),
    'U': (0.62, [((0, 1), (0, 0.22)), ((0, 0.22), (0.2, 0)), ((0.2, 0), (0.42, 0)), ((0.42, 0), (0.62, 0.22)), ((0.62, 0.22), (0.62, 1))]),
    '2': (0.6, [((0, 0.8), (0.18, 1)), ((0.18, 1), (0.42, 1)), ((0.42, 1), (0.6, 0.8)), ((0.6, 0.8), (0.6, 0.62)), ((0.6, 0.62), (0, 0)), ((0, 0), (0.6, 0))]),
    '7': (0.6, [((0, 1), (0.6, 1)), ((0.6, 1), (0.2, 0))]),
}


def text(a, b, word, middle, height, weight, slant=0.18, softness=0.0012):
    """Coverage of a word. a grows to the right of the reader and b upwards, in metres."""
    gap = 0.34
    width = sum(STROKES[c][0] for c in word) + gap * (len(word) - 1)
    v = (b - middle[1]) / height + 0.5
    h = (a - middle[0]) / height + width / 2 - slant * (v - 0.5)
    distance, start = np.full(np.shape(h), 9.0), 0.0
    for c in word:
        for p, q in STROKES[c][1]:
            p, q = np.array(p, float) + [start, 0], np.array(q, float) + [start, 0]
            d = q - p
            t = np.clip(((h - p[0]) * d[0] + (v - p[1]) * d[1]) / (d @ d), 0, 1)
            distance = np.minimum(distance, np.hypot(h - p[0] - t * d[0], v - p[1] - t * d[1]))
        start += STROKES[c][0] + gap
    return cover((weight / 2 - distance) * height, softness)


def cover(depth, softness=0.0012):
    """1 inside, 0 outside, with a soft edge about one pixel wide."""
    return np.clip(0.5 + depth / (2 * softness), 0, 1)


def mix(image, color, amount):
    image += (np.array(color) - image) * np.asarray(amount)[..., None]


def bands(p):
    """Colours that depend only on the place: blue nose, bands, ivory tail."""
    l, z = p[..., 1], p[..., 2]
    image = np.empty((*l.shape, 3))
    image[:] = BLUE
    t = l + 0.62 * z
    for limit, color in ((-0.06, OCHRE), (-0.16, IVORY), (-0.20, EARTH), (-0.36, IVORY)):
        mix(image, color, cover(limit - t))
    return image


def enlarge(points, rows, columns):
    """Smooth positions for every pixel from a coarse grid."""
    r, c = np.linspace(0, points.shape[0] - 1, rows), np.linspace(0, points.shape[1] - 1, columns)
    i, j = np.minimum(r.astype(int), points.shape[0] - 2), np.minimum(c.astype(int), points.shape[1] - 2)
    a, b = (r - i)[:, None, None], (c - j)[None, :, None]
    p = points[i] * (1 - a) + points[i + 1] * a
    return p[:, j] * (1 - b) + p[:, j + 1] * b


def paint(body):
    """Texture as rows from the bottom up, in sRGB."""
    image = np.empty((SIZE, SIZE, 3))
    l = np.linspace(*SIDE_L, SIZE)
    z = np.linspace(*SIDE_Z, SIDE_ROWS)
    side = np.stack([np.zeros((SIDE_ROWS, SIZE)), *np.meshgrid(l, z)], axis=-1)
    for k, sign in enumerate((1, -1)):
        part = bands(side)
        a, b = -sign * side[..., 1], side[..., 2]
        # Number on the door, as in a rally.
        x, y = np.abs(a - sign * 0.05) - 0.235, np.abs(b - 0.695) - 0.115
        corner = np.hypot(np.maximum(x + 0.03, 0), np.maximum(y + 0.03, 0)) - 0.03
        mix(part, IVORY, cover(-corner))
        part += (np.array(INK) - part) * text(a, b, '27', (sign * 0.05, 0.695), 0.15, 0.20)[..., None]
        part += (np.array(BLUE) - part) * text(a, b, 'TIZIU', (sign * 1.03, 0.80), 0.05, 0.22)[..., None]
        image[k * SIDE_ROWS : (k + 1) * SIDE_ROWS] = part
    # The empty area above the bonnet holds the plate and the badge.
    draw_labels(image)

    u, x = np.meshgrid(np.linspace(0, body.total, 180), np.linspace(-TOP_X, TOP_X, 24))
    point, _ = body.at(u.ravel())
    dl, dz = body._bend(point[:, 0], point[:, 1], np.abs(x.ravel()))
    places = np.stack([x.ravel(), point[:, 0] - dl, point[:, 1] - dz], axis=1)
    top = bands(enlarge(places.reshape(24, 180, 3), TOP_ROWS, SIZE))
    image[2 * SIDE_ROWS :] = top
    return image


PLATE = ((1500, 480), (400, 124))  # corner and size, in pixels
BADGE = ((1500, 620), (80, 48))


def draw_labels(image):
    (c, r), (w, h) = PLATE
    a, b = np.meshgrid((np.arange(w) + 0.5) / w * 0.31 - 0.155, (np.arange(h) + 0.5) / h * 0.096 - 0.048)
    part = np.empty((h, w, 3))
    part[:] = IVORY
    mix(part, INK, cover(np.maximum(np.abs(a) - 0.149, np.abs(b) - 0.042), 0.0005) - cover(np.maximum(np.abs(a) - 0.1515, np.abs(b) - 0.0445), 0.0005) * 0)
    mix(part, IVORY, cover(-np.maximum(np.abs(a) - 0.147, np.abs(b) - 0.040), 0.0005))
    mix(part, INK, text(a, b, 'TIZIU', (0, 0), 0.05, 0.17, slant=0))
    image[r : r + h, c : c + w] = part
    (c, r), (w, h) = BADGE
    a, b = np.meshgrid((np.arange(w) + 0.5) / w * 2 - 1, (np.arange(h) + 0.5) / h * 1.2 - 0.6)
    part = np.empty((h, w, 3))
    part[:] = BLUE
    # A bird in flight: two wings and a body.
    wing = np.minimum(0.42 - 0.75 * np.abs(a) - b, b - 0.16 + 0.42 * np.abs(a) + 0.35 * a * a)
    tail = np.minimum(b + 0.42, 0.13 - np.abs(a) - 0.12 * b)
    mix(part, IVORY, cover(np.maximum(np.minimum(wing, 0.85 - np.abs(a)), np.minimum(tail, 0.30 - b)), 0.015))
    image[r : r + h, c : c + w] = part


def side_uv(p, along=SIDE_L, height=SIDE_Z):
    row = np.where(p[:, 0] > 0, 0, SIDE_ROWS)
    v = (p[:, 2] - height[0]) / (height[1] - height[0]) * (SIDE_ROWS - 1) + 0.5 + row
    u = (p[:, 1] - along[0]) / (along[1] - along[0])
    return np.stack([u, v / SIZE], axis=1)


def top_uv(body, p):
    x = np.abs(p[:, 0])
    l, z = p[:, 1], p[:, 2]
    dl, dz = body._bend(l, z, x)
    u = body.along(np.stack([l + dl, z + dz], axis=1))
    v = 2 * SIDE_ROWS + (p[:, 0] / TOP_X + 1) / 2 * (TOP_ROWS - 1) + 0.5
    return np.stack([u / body.total, v / SIZE], axis=1)


def label_uv(p, region, center, size, turn):
    """turn is 1 when the reader sees x growing to the right, as in front of the car."""
    (c, r), (w, h) = region
    a = np.clip(turn * p[:, 0] / size[0] + 0.5, 0.01, 0.99)
    b = np.clip((p[:, 2] - center) / size[1] + 0.5, 0.02, 0.98)
    return np.stack([(c + a * w) / SIZE, (r + b * h) / SIZE], axis=1)
