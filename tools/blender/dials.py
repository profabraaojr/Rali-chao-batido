"""Texture of the instruments: revolutions, speed and the name on the dashboard."""

import math

import numpy as np

from livery import BLUE, INK, IVORY, OCHRE, STROKES, cover, mix, text

WIDTH, HEIGHT = 1024, 576
SIZE = 512
# The needle starts at the lower left and sweeps 270 degrees. The game uses the same numbers.
START, SWEEP = 45, 270
RED = (0.80, 0.13, 0.08)
SCALES = {  # maximum, step of the numbers, small marks per number, divisor of the numbers, warning
    'rpm': (8000, 1000, 4, 1000, 6500),
    'speed': (200, 20, 2, 1, None),
}

STROKES.update({
    '0': (0.55, [((0, 0.2), (0, 0.8)), ((0, 0.8), (0.18, 1)), ((0.18, 1), (0.37, 1)), ((0.37, 1), (0.55, 0.8)), ((0.55, 0.8), (0.55, 0.2)), ((0.55, 0.2), (0.37, 0)), ((0.37, 0), (0.18, 0)), ((0.18, 0), (0, 0.2))]),
    '1': (0.25, [((0, 0.8), (0.25, 1)), ((0.25, 1), (0.25, 0))]),
    '3': (0.55, [((0, 1), (0.55, 1)), ((0.55, 1), (0.25, 0.58)), ((0.25, 0.58), (0.4, 0.58)), ((0.4, 0.58), (0.55, 0.42)), ((0.55, 0.42), (0.55, 0.16)), ((0.55, 0.16), (0.4, 0)), ((0.4, 0), (0, 0))]),
    '4': (0.6, [((0.42, 0), (0.42, 1)), ((0.42, 1), (0, 0.3)), ((0, 0.3), (0.6, 0.3))]),
    '5': (0.55, [((0.52, 1), (0.05, 1)), ((0.05, 1), (0, 0.56)), ((0, 0.56), (0.4, 0.6)), ((0.4, 0.6), (0.55, 0.44)), ((0.55, 0.44), (0.55, 0.16)), ((0.55, 0.16), (0.4, 0)), ((0.4, 0), (0, 0))]),
    '6': (0.55, [((0.45, 1), (0.1, 0.62)), ((0.1, 0.62), (0, 0.38)), ((0, 0.38), (0, 0.16)), ((0, 0.16), (0.15, 0)), ((0.15, 0), (0.4, 0)), ((0.4, 0), (0.55, 0.16)), ((0.55, 0.16), (0.55, 0.42)), ((0.55, 0.42), (0.4, 0.57)), ((0.4, 0.57), (0.06, 0.55))]),
    '8': (0.55, [((0.14, 0.53), (0.03, 0.68)), ((0.03, 0.68), (0.03, 0.86)), ((0.03, 0.86), (0.15, 1)), ((0.15, 1), (0.4, 1)), ((0.4, 1), (0.52, 0.86)), ((0.52, 0.86), (0.52, 0.68)), ((0.52, 0.68), (0.41, 0.53)), ((0.41, 0.53), (0.14, 0.53)), ((0.14, 0.53), (0, 0.38)), ((0, 0.38), (0, 0.15)), ((0, 0.15), (0.15, 0)), ((0.15, 0), (0.4, 0)), ((0.4, 0), (0.55, 0.15)), ((0.55, 0.15), (0.55, 0.38)), ((0.55, 0.38), (0.41, 0.53))]),
    'k': (0.45, [((0, 0), (0, 1)), ((0, 0.3), (0.42, 0.68)), ((0.15, 0.44), (0.45, 0))]),
    'm': (0.8, [((0, 0), (0, 0.66)), ((0, 0.5), (0.2, 0.66)), ((0.2, 0.66), (0.4, 0.5)), ((0.4, 0.5), (0.4, 0)), ((0.4, 0.5), (0.6, 0.66)), ((0.6, 0.66), (0.8, 0.5)), ((0.8, 0.5), (0.8, 0))]),
    '/': (0.4, [((0, -0.1), (0.4, 1.1))]),
    'h': (0.45, [((0, 0), (0, 1)), ((0, 0.5), (0.22, 0.66)), ((0.22, 0.66), (0.45, 0.5)), ((0.45, 0.5), (0.45, 0))]),
    'r': (0.32, [((0, 0), (0, 0.66)), ((0, 0.45), (0.32, 0.66))]),
    'p': (0.45, [((0, -0.3), (0, 0.66)), ((0, 0.66), (0.45, 0.6)), ((0.45, 0.6), (0.45, 0.05)), ((0.45, 0.05), (0, 0))]),
    'x': (0.45, [((0, 0), (0.45, 0.66)), ((0, 0.66), (0.45, 0))]),
})


def dial(name):
    """Face of one instrument in a square from -1 to 1."""
    top, step, small, divisor, warning = SCALES[name]
    line = (np.arange(SIZE) + 0.5) / SIZE * 2 - 1
    a, b = np.meshgrid(line, line)
    soft = 1.5 / SIZE
    image = np.empty((SIZE, SIZE, 3))
    image[:] = INK
    radius = np.hypot(a, b)
    turn = np.degrees(np.arctan2(-a, -b)) % 360  # clockwise from straight down
    if warning:
        limits = START + SWEEP * warning / top, START + SWEEP
        ring = np.minimum(0.93 - radius, radius - 0.875)
        inside = (turn > limits[0]) & (turn < limits[1])
        mix(image, RED, cover(ring, soft) * inside)
    for i in range(top // step * small + 1):
        value = i * step / small
        angle = math.radians(START + SWEEP * value / top)
        out = np.array([-math.sin(angle), -math.cos(angle)])
        along, across = a * out[0] + b * out[1], np.abs(a * out[1] - b * out[0])
        main = i % small == 0
        inner, half = (0.76, 0.014) if main else (0.84, 0.007)
        mix(image, RED if warning and value >= warning else IVORY, cover(np.minimum(np.minimum(half - across, 0.93 - along), along - inner), soft))
        if main:
            place = out * (0.60 if name == 'rpm' else 0.585)
            size = 0.17 if name == 'rpm' else 0.115
            mark = text(a, b, str(int(value / divisor)), place, size, 0.17, slant=0, softness=soft)
            mix(image, IVORY, mark)
    mix(image, OCHRE, text(a, b, 'rpm' if name == 'rpm' else 'km/h', (0, -0.40), 0.10, 0.16, slant=0, softness=soft))
    if name == 'rpm':
        mix(image, OCHRE, text(a, b, 'x1000', (0, -0.58), 0.08, 0.16, slant=0, softness=soft))
    return image


def atlas():
    image = np.zeros((HEIGHT, WIDTH, 3))
    image[:] = BLUE
    image[:SIZE, :SIZE] = dial('rpm')
    image[:SIZE, SIZE:] = dial('speed')
    a, b = np.meshgrid((np.arange(290) + 0.5) / 290 * 0.15 - 0.075, (np.arange(64) + 0.5) / 64 * 0.033 - 0.0165)
    mix(image[SIZE:, :290], IVORY, text(a, b, 'TIZIU', (0, 0), 0.017, 0.2))
    return image


def coordinates(kind, points, places, radius, name_center=(-0.42, 0.785)):
    if kind == 'name':
        u = (0.5 - (points[:, 0] - name_center[0]) / 0.15) * 290
        v = SIZE + ((points[:, 2] - name_center[1]) / 0.033 + 0.5) * 64
    else:
        place = np.array(places[kind[5:]])
        offset = points - place
        height = np.sign(offset[:, 2]) * np.hypot(offset[:, 1], offset[:, 2])
        u = (0.5 - offset[:, 0] / radius / 2) * SIZE + (SIZE if kind == 'dial_speed' else 0)
        v = (0.5 + height / radius / 2) * SIZE
    return np.stack([u / WIDTH, v / HEIGHT], axis=1)
