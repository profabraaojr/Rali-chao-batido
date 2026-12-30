"""Sticker of the rear window, common to every vehicle."""

from pathlib import Path

import bpy
import numpy as np

SOURCE = Path(__file__).parents[2] / 'content/art/rear-window.webp'
# Area of the picture that holds the sticker, in pixels from the top left, and its outline.
LEFT, TOP, WIDTH, HEIGHT = 0, 142, 1774, 618
MIDDLE = (887, 451)
OUTLINE = [
    (10, 366), (48, 278), (97, 215), (141, 194), (300, 174), (500, 158), (890, 147), (1280, 158), (1480, 174), (1640, 197),
    (1688, 222), (1728, 288), (1765, 372), (1768, 560), (1770, 680), (1752, 694), (1500, 733), (1200, 750), (890, 753),
    (580, 750), (280, 733), (22, 698), (6, 678), (8, 520),
]


def outline(middle, scale):
    """Edge on the car, in (distance along the profile, x). Seen from behind, x grows to the left."""
    return np.array([(middle + (y - MIDDLE[1]) * scale, (MIDDLE[0] - x) * scale) for x, y in OUTLINE])


def coordinates(places, middle, scale):
    x = MIDDLE[0] - places[:, 1] / scale
    y = MIDDLE[1] + (places[:, 0] - middle) / scale
    return np.stack([(x - LEFT) / WIDTH, 1 - (y - TOP) / HEIGHT], axis=1)


def picture(folder):
    """Cropped picture, 1024 pixels wide, as a JPEG."""
    source = bpy.data.images.load(str(SOURCE))
    w, h = source.size
    pixels = np.array(source.pixels[:], np.float32).reshape(h, w, 4)
    pixels = pixels[h - TOP - HEIGHT : h - TOP, LEFT : LEFT + WIDTH]
    # The area outside the outline is empty; black avoids a light halo at the edge.
    pixels[..., :3] *= pixels[..., 3:]
    pixels[..., 3] = 1
    result = bpy.data.images.new('rear-window', WIDTH, HEIGHT)
    result.pixels.foreach_set(np.ascontiguousarray(pixels).ravel())
    result.scale(1024, 356)
    result.filepath_raw = str(Path(folder) / 'rear-window.jpg')
    result.file_format = 'JPEG'
    result.save(quality=88)
    return bpy.data.images.load(result.filepath_raw)
