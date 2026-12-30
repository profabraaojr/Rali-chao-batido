"""Car body as one continuous surface, and panels cut from it.

Design coordinates: x to the left, l forwards, z up, in metres. The ground is z = 0 and l = 0 is
halfway between the axles. The body is the rounded intersection of a side profile, extruded with
some curvature, and a width that depends on height and length.

A panel is drawn in a flat domain (side view, or profile length by width) and lifted to the
surface. Its normals come from the surface, so reflections run undisturbed across the gaps.
"""

import math

import numpy as np
from mathutils.geometry import delaunay_2d_cdt

STEP = 1e-3


class Detail:
    """Density of the mesh being built: 1 for the full car, more for the light versions."""

    scale = 1.0

    @classmethod
    def spacing(cls, value):
        return value * cls.scale


def smoothstep(low, high, value):
    t = np.clip((np.asarray(value, float) - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def unit(vectors):
    return vectors / np.maximum(np.linalg.norm(vectors, axis=-1, keepdims=True), 1e-12)


def rounded(corners, spacing=0.07, closed=True):
    """Polygon with rounded corners. Each corner is (a, b) or (a, b, radius)."""
    spacing = Detail.spacing(spacing)
    points = [np.array(c[:2], float) for c in corners]
    radii = [c[2] if len(c) > 2 else 0 for c in corners]
    count = len(points)
    result = []
    for i, (point, radius) in enumerate(zip(points, radii)):
        if radius <= 0 or (not closed and i in (0, count - 1)):
            result.append(point)
            continue
        before = unit(points[i - 1] - point)
        after = unit(points[(i + 1) % count] - point)
        half = math.acos(np.clip(before @ after, -1, 1)) / 2
        reach = min(
            radius / math.tan(half),
            0.49 * np.linalg.norm(points[i - 1] - point),
            0.49 * np.linalg.norm(points[(i + 1) % count] - point),
        )
        radius = reach * math.tan(half)
        center = point + unit(before + after) * radius / math.sin(half)
        start = point + before * reach - center
        end = point + after * reach - center
        a0 = math.atan2(start[1], start[0])
        turn = (math.atan2(end[1], end[0]) - a0 + math.pi) % (2 * math.pi) - math.pi
        parts = max(2, math.ceil(abs(turn) / min(0.36 * Detail.scale, 0.9)))
        for k in range(parts + 1):
            angle = a0 + turn * k / parts
            result.append(center + radius * np.array([math.cos(angle), math.sin(angle)]))
    return resample(np.array(result), spacing, closed)


def resample(points, spacing, closed=True):
    """Divides long segments, keeping every original point."""
    spacing = Detail.spacing(spacing)
    result = []
    count = len(points)
    for i in range(count if closed else count - 1):
        a, b = points[i], points[(i + 1) % count]
        length = np.linalg.norm(b - a)
        if length < 1e-6:
            continue
        parts = max(1, math.ceil(length / spacing))
        result.extend(a + (b - a) * k / parts for k in range(parts))
    if not closed:
        result.append(points[-1])
    return np.array(result)


def signed_area(points):
    x, y = points[:, 0], points[:, 1]
    return 0.5 * np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y)


def inside(polygon, points):
    result = np.zeros(len(points), bool)
    x, y = points[:, 0], points[:, 1]
    for a, b in zip(polygon, np.roll(polygon, -1, axis=0)):
        crosses = (a[1] > y) != (b[1] > y)
        if crosses.any():
            at = a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1] + 1e-15)
            result ^= crosses & (x < at)
    return result


def distance_to_lines(points, starts, ends, chunk=4000):
    """Distance from each point to the closest segment."""
    result = np.empty(len(points))
    along = ends - starts
    square = np.maximum(np.sum(along * along, axis=1), 1e-18)
    for i in range(0, len(points), chunk):
        relative = points[i : i + chunk, None, :] - starts[None]
        t = np.clip(np.sum(relative * along, axis=2) / square, 0, 1)
        gap = relative - t[..., None] * along
        result[i : i + chunk] = np.sqrt(np.min(np.sum(gap * gap, axis=2), axis=1))
    return result


class Outline:
    """Closed line of a panel. Open edges continue in a neighbour and get no rim."""

    def __init__(self, points, open_edges=None):
        points = np.asarray(points, float)
        count = len(points)
        flags = np.zeros(count, bool) if open_edges is None else np.asarray(open_edges, bool)
        if signed_area(points) < 0:
            points = points[::-1]
            flags = np.roll(flags[::-1], -1)
        self.points, self.open = points, flags

    def inset(self, amount, everywhere=False):
        """Moves the rim inwards by an amount (outwards when negative)."""
        after = unit(np.roll(self.points, -1, axis=0) - self.points)
        before = np.roll(after, 1, axis=0)
        normal = lambda d: np.stack([-d[:, 1], d[:, 0]], axis=1)
        n0, n1 = normal(before), normal(after)
        d1 = np.where(self.open & (not everywhere), 0.0, amount)
        d0 = np.roll(d1, 1)
        cross = n0[:, 0] * n1[:, 1] - n0[:, 1] * n1[:, 0]
        flat = np.abs(cross) < 0.15
        safe = np.where(flat, 1, cross)
        miter = np.stack(
            [(d0 * n1[:, 1] - d1 * n0[:, 1]) / safe, (n0[:, 0] * d1 - n1[:, 0] * d0) / safe], axis=1
        )
        mean = unit(n0 + n1) * ((d0 + d1) / 2)[:, None]
        move = np.where(flat[:, None], mean, miter)
        size = np.linalg.norm(move, axis=1, keepdims=True)
        return self.points + move * np.minimum(1, 3 * abs(amount) / np.maximum(size, 1e-9))


class Body:
    def __init__(self, profile, width, corner, crown, sweep):
        """
        profile: closed side view, starting at the bottom of the nose and passing over the roof
        width(l, z), corner(l, z): half width and radius between side and top
        crown(l, z), sweep(l, z): how far the middle stands above, and ahead of, the edges
        """
        self.profile = resample(np.asarray(profile, float), 0.003 / Detail.scale)
        self.ends = np.roll(self.profile, -1, axis=0)
        self.width, self.corner, self.crown, self.sweep = width, corner, crown, sweep
        lengths = np.linalg.norm(self.ends - self.profile, axis=1)
        self.u = np.concatenate([[0], np.cumsum(lengths)[:-1]])
        self.total = float(np.sum(lengths))
        tangent = unit(np.roll(self.profile, -3, axis=0) - np.roll(self.profile, 3, axis=0))
        self.normal = np.stack([tangent[:, 1], -tangent[:, 0]], axis=1)
        if signed_area(self.profile) < 0:
            self.normal = -self.normal
        self._index()

    def _index(self, spacing=0.01):
        """Grid with the closest profile segment, so that a query only looks at its neighbours."""
        self.spacing, self.low = spacing, self.profile.min(axis=0) - 0.4
        size = np.ceil((self.profile.max(axis=0) + 0.4 - self.low) / spacing).astype(int) + 1
        nodes = np.stack(np.meshgrid(*[np.arange(n) for n in size], indexing='ij'), -1)
        nodes = nodes.reshape(-1, 2) * spacing + self.low
        coarse = self.profile[::3]
        square = np.sum(coarse * coarse, axis=1)
        nearest = np.empty(len(nodes), int)
        for i in range(0, len(nodes), 4000):
            nearest[i : i + 4000] = np.argmin(square - 2 * nodes[i : i + 4000] @ coarse.T, axis=1)
        self.nearest = (nearest * 3).reshape(size)
        self.within = inside(self.profile, nodes).reshape(size)

    def _signed(self, points):
        cell = np.rint((points - self.low) / self.spacing).astype(int)
        cell = np.clip(cell, 0, np.array(self.nearest.shape) - 1)
        around = self.nearest[cell[:, 0], cell[:, 1]][:, None] + np.arange(-7, 8)
        around %= len(self.profile)
        starts, along = self.profile[around], (self.ends - self.profile)[around]
        relative = points[:, None] - starts
        t = np.clip(np.sum(relative * along, axis=2) / np.sum(along * along, axis=2), 0, 1)
        gap = relative - t[..., None] * along
        square = np.sum(gap * gap, axis=2)
        best = np.argmin(square, axis=1)
        row = np.arange(len(points))
        distance = np.sqrt(square[row, best])
        side = np.sum(gap[row, best] * self.normal[around[row, best]], axis=1) < 0
        # Beside the line the normal tells the side; farther away, the grid does.
        side = np.where(distance < 1.5 * self.spacing, side, self.within[cell[:, 0], cell[:, 1]])
        return np.where(side, -distance, distance)

    def _bend(self, l, z, x):
        square = (x / 0.75) ** 2
        return self.sweep(l, z) * square, self.crown(l, z) * square

    def value(self, p):
        """Approximate signed distance; negative inside. p has columns x, l, z."""
        x, l, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        l0, z0 = l, z
        for _ in range(3):
            dl, dz = self._bend(l0, z0, x)
            l0, z0 = l + dl, z + dz
        a = self._signed(np.stack([l0, z0], axis=1))
        b = x - self.width(l, z)
        r = self.corner(l, z)
        both = (a > -r) & (b > -r)
        round_part = np.sqrt(np.maximum(a + r, 0) ** 2 + np.maximum(b + r, 0) ** 2) - r
        return np.where(both, round_part, np.maximum(a, b))

    def gradient(self, p):
        result = np.empty_like(p)
        for axis in range(3):
            move = np.zeros(3)
            move[axis] = 4 * STEP
            result[:, axis] = self.value(p + move) - self.value(p - move)
        return unit(result)

    def solve(self, start, direction, offset):
        """Follows a fixed direction until the surface, or the one parallel to it."""
        p = start.copy()
        for _ in range(9):
            here = self.value(p) - offset
            slope = (self.value(p + STEP * direction) - offset - here) / STEP
            slope = np.where(np.abs(slope) < 0.2, 0.2, slope)
            p -= np.clip(here / slope, -0.08, 0.08)[:, None] * direction
        return p

    def side(self, points, offset=0.0):
        """Lifts points of the side view (l, z) to the left side of the body."""
        l, z = points[:, 0], points[:, 1]
        start = np.stack([self.width(l, z) - 0.005, l, z], axis=1)
        direction = np.tile([1.0, 0, 0], (len(points), 1))
        return self.solve(start, direction, offset)

    def at(self, u):
        """Point and normal of the profile at a distance along it."""
        u = np.asarray(u, float)
        pick = lambda values: np.interp(u, self.u, values)
        point = np.stack([pick(self.profile[:, 0]), pick(self.profile[:, 1])], axis=1)
        normal = np.stack([pick(self.normal[:, 0]), pick(self.normal[:, 1])], axis=1)
        return point, unit(normal)

    def top(self, points, offset=0.0):
        """Lifts points (distance along the profile, x) to nose, bonnet, roof or tail."""
        point, normal = self.at(points[:, 0])
        x = points[:, 1]
        dl, dz = self._bend(point[:, 0], point[:, 1], np.abs(x))
        start = np.stack([x, point[:, 0] - dl, point[:, 1] - dz], axis=1)
        direction = np.stack([np.zeros(len(x)), normal[:, 0], normal[:, 1]], axis=1)
        return self.solve(start, direction, offset)

    def along(self, points):
        """Distance along the profile of the places closest to some points (l, z)."""
        cell = np.rint((points - self.low) / self.spacing).astype(int)
        cell = np.clip(cell, 0, np.array(self.nearest.shape) - 1)
        around = self.nearest[cell[:, 0], cell[:, 1]][:, None] + np.arange(-7, 8)
        around = np.clip(around, 0, len(self.profile) - 1)
        square = np.sum((points[:, None] - self.profile[around]) ** 2, axis=2)
        return self.u[around[np.arange(len(points)), np.argmin(square, axis=1)]]

    def stations(self, u0, u1, step=0.07, angle=0.2):
        """Distances along the profile, closer together where it bends."""
        step, angle = Detail.spacing(step), min(Detail.spacing(angle), 0.6)
        index = np.flatnonzero((self.u > min(u0, u1)) & (self.u < max(u0, u1)))
        result, last = [min(u0, u1)], None
        for i in index:
            if last is None:
                last = self.normal[i]
            turned = math.acos(np.clip(last @ self.normal[i], -1, 1))
            if self.u[i] - result[-1] > step or turned > angle:
                result.append(self.u[i])
                last = self.normal[i]
        if max(u0, u1) - result[-1] < 0.004 and len(result) > 1:
            result.pop()
        result = np.array([*result, max(u0, u1)])
        return result if u0 < u1 else result[::-1]

    def rows(self, u0, u1):
        """Points across the car on every bend of the profile."""
        u = self.stations(u0, u1, step=9)
        x = np.linspace(-0.8, 0.8, int(20 / Detail.scale) + 1)
        return np.stack(np.meshgrid(u, x, indexing='ij'), -1).reshape(-1, 2)

    def mark(self, l, z):
        """Distance along the profile of its point closest to (l, z)."""
        return float(self.u[np.argmin(np.hypot(self.profile[:, 0] - l, self.profile[:, 1] - z))])

    def seam(self, u, offset=0.0):
        """Middle of the rounded corner between top and side. Returns x and the 3D points."""
        point, normal = self.at(u)

        def corner(x):
            dl, dz = self._bend(point[:, 0], point[:, 1], x)
            return point[:, 0] - dl, point[:, 1] - dz

        # First crossing with the side, from the middle outwards, as if the corner were sharp.
        x, found = np.full(len(u), 0.45), np.zeros(len(u), bool)
        for _ in range(60):
            found |= x > self.width(*corner(x))
            x = np.where(found, x, x + 0.01)
        low, high = x - 0.01, x
        for _ in range(12):
            x = (low + high) / 2
            over = x > self.width(*corner(x))
            low, high = np.where(over, low, x), np.where(over, x, high)
        # From there, straight in to the rounded surface.
        l, z = corner(x)
        diagonal = unit(np.stack([np.ones(len(u)), normal[:, 0], normal[:, 1]], axis=1))
        p = self.solve(np.stack([x, l, z], axis=1) - 0.01 * diagonal, diagonal, offset)
        # The panels on both sides must find the very same points.
        x = p[:, 0]
        return x, self.top(np.stack([u, x], axis=1), offset)


class Mesh:
    """Vertices, normals and triangles of one material, before they reach Blender."""

    def __init__(self):
        self.points, self.normals, self.faces, self.count = [], [], [], 0

    def add(self, points, normals, faces):
        self.points.append(np.asarray(points, float))
        self.normals.append(np.asarray(normals, float))
        self.faces.append(np.asarray(faces, int).reshape(-1, 3) + self.count)
        self.count += len(points)

    def arrays(self):
        """Joined arrays, with every triangle facing the side of its normals."""
        points, normals = np.concatenate(self.points), np.concatenate(self.normals)
        faces = np.concatenate(self.faces)
        a, b, c = (points[faces[:, i]] for i in range(3))
        facing = np.sum(np.cross(b - a, c - a) * normals[faces].sum(axis=1), axis=1)
        faces[facing < 0] = faces[facing < 0][:, ::-1]
        area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
        return points, normals, faces[area > 1e-10]


def triangulate(outline, holes, spacing, extra=()):
    """Points and triangles that fill an outline, with regular points in the middle."""
    rings = [outline, *holes]
    starts = np.concatenate(rings)
    ends = np.concatenate([np.roll(r, -1, axis=0) for r in rings])
    low, high = outline.min(axis=0), outline.max(axis=0)
    rows = np.arange(low[1], high[1], spacing * 0.866)
    grid = [
        np.stack([np.arange(low[0] + (i % 2) * spacing / 2, high[0], spacing)] * 2, axis=1)
        * [1, 0]
        + [0, z]
        for i, z in enumerate(rows)
    ]
    inner = np.concatenate(grid)

    def keep(points, gap):
        valid = inside(outline, points)
        for hole in holes:
            valid &= ~inside(hole, points)
        points = points[valid]
        return points[distance_to_lines(points, starts, ends) > gap] if len(points) else points

    fine = keep(np.concatenate(extra), 0.012) if len(extra) else np.empty((0, 2))
    inner = keep(inner, spacing * 0.45)
    if len(fine) and len(inner):
        inner = inner[distance_to_lines(inner, fine, fine + 1e-9) > spacing * 0.5]
    points = np.concatenate([starts, fine, inner])
    edges, base = [], 0
    for ring in rings:
        n = len(ring)
        edges += [(base + i, base + (i + 1) % n) for i in range(n)]
        base += n
    result = delaunay_2d_cdt([tuple(p) for p in points], edges, [], 1, 1e-7)
    flat = np.array([tuple(v) for v in result[0]])
    faces = np.array([f for f in result[2] if len(f) == 3])
    middle = flat[faces].mean(axis=1)
    valid = inside(outline, middle)
    for hole in holes:
        valid &= ~inside(hole, middle)
    return flat, faces[valid]


def panel(meshes, material, lift, normal, outline, holes=(), offset=0.0, spacing=0.09,
          gap=0.0022, bevel=0.003, depth=0.018, backing=None, points=None):
    """
    Adds a panel with rounded rims. lift(points, offset) gives 3D points and normal(points3d) their
    normals. With a backing, a flange behind each rim closes the gap to the neighbour. points are
    extra places, in the flat domain, that the triangles must respect.
    """
    spacing = Detail.spacing(spacing)
    if Detail.scale > 1:
        # Without gaps the light versions need no rims behind them.
        gap, bevel, backing = min(gap, 0), 0, None
        if depth < 0.03:
            depth = 0.012
    outline = outline if isinstance(outline, Outline) else Outline(outline)
    holes = [h if isinstance(h, Outline) else Outline(h) for h in holes]
    # A hole is an outline seen from the other side: its rim moves outwards.
    rings = [(outline, 1.0)] + [(h, -1.0) for h in holes]
    extra = [] if points is None else [points]
    if outline.open.any():
        near = outline.open | np.roll(outline.open, 1)
        extra += [outline.inset(d, everywhere=True)[near] for d in (0.014, 0.034)]
    face_rings = [ring.inset(sign * (gap + bevel)) for ring, sign in rings]
    flat, faces = triangulate(face_rings[0], face_rings[1:], spacing, extra)
    surface = lift(flat, offset)
    meshes[material].add(surface, normal(surface), faces)

    for ring, sign in rings:
        inner = lift(ring.inset(sign * (gap + bevel)), offset)
        edge = lift(ring.inset(sign * gap), offset - bevel)
        deep = lift(ring.inset(sign * gap), offset - depth)
        out = lift(ring.inset(-sign * 0.008), offset - depth)
        n = normal(inner)
        side = out - deep
        side = unit(side - np.sum(side * n, axis=1, keepdims=True) * n)
        rim = ~ring.open
        if bevel:
            strip(meshes[material], [inner, edge, deep], [n, unit(n + side), side], rim)
        else:
            strip(meshes[material], [edge, deep], [side, side], rim)
        if backing:
            strip(meshes[backing], [deep, out], [n, n], rim)


def strip(mesh, rows, normals, use):
    """Bands of triangles between consecutive closed rows of points."""
    n = len(rows[0])
    for i in range(len(rows) - 1):
        index = np.flatnonzero(use)
        after = (index + 1) % n
        quads = np.concatenate(
            [np.stack([index, after, index + n], 1), np.stack([after, after + n, index + n], 1)]
        )
        mesh.add(np.concatenate(rows[i : i + 2]), np.concatenate(normals[i : i + 2]), quads)
