"""
Builds the RX-01. Usage: export_rx01.py [FOLDER] [--views FOLDER view ...]

Without options it writes to content/vehicles: rx-01.glb and rx-01-cabin.glb, which the game loads,
and source/rx-01.blend, with the whole car assembled in named parts.
"""

import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import export  # noqa: E402
import livery  # noqa: E402
import preview  # noqa: E402
import rx01  # noqa: E402
import rx01_cabin  # noqa: E402
import rx01_livery as paint  # noqa: E402
import sticker  # noqa: E402
import tiziu  # noqa: E402

PALETTE = {
    **export.PALETTE,
    'rim': ((0.10, 0.10, 0.11), 0.35, 0.6), 'caliper': ((0.93, 0.36, 0.03), 0.45, 0), 'cage': ((0.80, 0.81, 0.82), 0.4, 0),
    'lining': ((0.17, 0.18, 0.20), 0.75, 0), 'belt': ((0.03, 0.22, 0.62), 0.8, 0), 'flap': ((0.93, 0.36, 0.03), 0.6, 0),
    'button': ((0.98, 0.77, 0.03), 0.5, 0), 'blue': (paint.BLUE, 0.35, 0.3),
}
SOLID = {'paint': 'paint', 'plate': 'paint', 'banner': 'paint', 'glass': 'glass', 'lens': 'lens', 'led': 'led', 'red': 'brake',
         'reverse': 'reverse', 'sticker': 'sticker', 'carbon': 'carbon', 'screen': 'screen'}
CABIN = ('cabin', 'Interior', 'Cockpit', 'DriverSeat', 'PassengerSeat', 'steering', 'screen')


def twill():
    """One repeat of carbon fibre cloth: threads that pass over two and under two."""
    size = 64
    row, column = np.mgrid[0:size, 0:size]
    thread = size // 8
    over = ((row // thread + column // thread) % 4) < 2
    along = np.where(over, column % thread, row % thread) / (thread - 1) * 2 - 1
    shade = np.where(over, 0.185, 0.095) * (1 - 0.35 * along**2)
    return np.repeat(shade[..., None], 3, axis=2) * [0.96, 0.98, 1.05]


def materials(body):
    image, material = export.image, export.material
    colors = np.array([[c for c, _, _ in PALETTE.values()]])
    surface = np.array([[(1, r, m) for _, r, m in PALETTE.values()]], float)
    return {
        'paint': material('paint', roughness=0.34, metallic=0.35, texture=image('rx01-livery', paint.paint(body)), coat=1.0),
        'trim': material('trim', texture=image('rx01-palette', colors), surface=image('rx01-surface', surface, True)),
        'carbon': material('carbon', roughness=0.32, texture=image('carbon', twill()), coat=1.0),
        'glass': material('glass', (0.04, 0.05, 0.06), 0.05, alpha=0.45),
        'lens': material('lens', (0.9, 0.93, 0.95), 0.05, alpha=0.08),
        'led': material('led', (0.95, 0.97, 1.0), 0.3, glow=(0.95, 0.97, 1.0)),
        'brake': material('brake', (0.42, 0.02, 0.02), 0.2),
        'reverse': material('reverse', (0.62, 0.62, 0.60), 0.2),
        'sticker': material('sticker', roughness=0.45, texture=sticker.picture(tempfile.mkdtemp())),
        'screen': material('screen', (0.01, 0.012, 0.016), 0.25),
    }


def place(body, zone, kind, p):
    """Place of each vertex in the textures."""
    if kind in PALETTE:
        return np.tile([(list(PALETTE).index(kind) + 0.5) / len(PALETTE), 0.5], (len(p), 1))
    if kind == 'paint':
        return paint.top_uv(body, p) if zone == 'center' else livery.side_uv(p, paint.SIDE_L, paint.SIDE_Z)
    if kind == 'carbon':
        return np.stack([p[:, 0] + p[:, 1], p[:, 2] + 0.5 * p[:, 1]], axis=1) * 14
    if kind == 'plate':
        return livery.label_uv(p, paint.PLATE, 0.5805, (0.31, 0.096), -1)
    if kind == 'screen':
        w, h = rx01_cabin.SCREEN_SIZE
        return np.stack([0.5 - p[:, 0] / w, 0.5 + p[:, 2] / h], axis=1)
    if kind in ('banner', 'sticker'):
        windscreen, rear, _, _ = rx01.window_outlines(body)
        along = paint.flat(body, p)
        if kind == 'sticker':
            middle = (rear[:, 0].min() + rear[:, 0].max()) / 2
            return sticker.coordinates(np.stack([along, p[:, 0]], axis=1), middle, rx01.STICKER_SCALE)
        (c, r), (w, h) = paint.BANNER
        a = p[:, 0] / paint.BANNER_SIZE[0] + 0.5
        b = (along - windscreen[:, 0].max() + 0.115) / paint.BANNER_SIZE[1]
        return np.stack([c + np.clip(a, 0.01, 0.99) * w, r + np.clip(b, 0.02, 0.98) * h], axis=1) / livery.SIZE
    return np.zeros((len(p), 2))


def empty(name, parent=None):
    o = bpy.data.objects.new(name, None)
    o.empty_display_size = 0.1
    bpy.context.scene.collection.objects.link(o)
    o.parent = parent
    return o


def scene():
    """The parts that the game loads, by name."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objects, looks = {}, None
    make = lambda name, pieces: export.add(name, body, pieces, looks, place, SOLID)
    whole = lambda zones: [('center', zones['center'], False), ('left', zones['left'], False), ('left', zones['left'], True), ('trim', zones['trim'], False)]
    for level in (0, 1):
        body, parts, moving = rx01.build(level)
        looks = looks or materials(body)
        if level == 0:
            objects['body_0'] = empty('body_0')
            for name, zones in parts.items():
                objects[name] = make(name, whole(zones))
                objects[name].parent = objects['body_0']
            meshes = rx01.new_meshes()
            rx01_cabin.build_light(meshes, body)
            objects['interior'] = make('interior', [('inside', meshes, False)])
            cabin = rx01_cabin.build_cabin(body)
            objects['cabin'] = empty('cabin')
            for name, meshes in cabin.items():
                objects[name] = make(name, [('inside', meshes, False)])
                if name not in ('steering', 'screen'):
                    objects[name].parent = objects['cabin']
            for name, ((x, l, z), tilt) in (('steering', rx01_cabin.WHEEL), ('screen', rx01_cabin.SCREEN)):
                objects[name].location, objects[name].rotation_euler = (x, -l, z), (tilt, 0, 0)
        else:
            objects['body_1'] = make('body_1', [piece for zones in parts.values() for piece in whole(zones)])
        objects[f'wheel_{level}'] = make(f'wheel_{level}', [('wheel', moving['wheel'], False)])
        for name in rx01.MOVING if level == 0 else ():
            objects[name] = make(name, [(name, moving[name], False)])
    objects['body_2'] = export.simplify(objects['body_1'], 'body_2', 0.33)
    far = rx01.new_meshes()
    tiziu.build_far_wheel(far)
    for mesh in far.values():
        mesh.points = [p * rx01.WHEEL_RADIUS / tiziu.WHEEL_RADIUS for p in mesh.points]
    objects['wheel_2'] = make('wheel_2', [('wheel', far, False)])
    return objects


def triangles(objects):
    count = {name: len(o.data.polygons) if o.data else sum(len(c.data.polygons) for c in o.children) for name, o in objects.items()}
    gear = 2 * (count['hub_front'] + count['hub_rear']) + 4 * (count['shaft'] + count['spring'] + count['arm']) + count['interior']
    levels = [count[f'body_{i}'] + 4 * count[f'wheel_{i}'] + (gear if i == 0 else 0) for i in range(3)]
    return {'levels': levels, 'interior': count['interior'], 'cabin': count['cabin'] + count['steering'] + count['screen']}


def assemble(objects):
    """The whole car under one root, with a pivot for each wheel. The versions for the game go to a hidden collection."""
    versions = bpy.data.collections.new('Game versions')
    bpy.context.scene.collection.children.link(versions)
    root = empty('RX-01')
    for name in rx01.COMPONENTS:
        objects[name].parent = root
    for name in CABIN[1:]:
        objects[name].parent = root
    objects['steering'].name, objects['screen'].name = 'SteeringWheel', 'DigitalDisplay'
    for name in ('body_0', 'body_1', 'body_2', 'interior', 'cabin', 'wheel_0', 'wheel_1', 'wheel_2', *rx01.MOVING):
        bpy.context.scene.collection.objects.unlink(objects[name])
        versions.objects.link(objects[name])
    versions.hide_render = versions.hide_viewport = True
    groups = {name: empty(name, root) for name in ('FrontWheels', 'RearWheels', 'FrontSuspension', 'RearSuspension', 'Brakes')}

    def copy(source, name, group, location, side):
        o = objects[source].copy()
        o.name, o.parent, o.location, o.scale.x = name, groups[group], location, side
        bpy.context.scene.collection.objects.link(o)
        return o
    for axle, end in ((rx01.FRONT, 'Front'), (rx01.REAR, 'Rear')):
        for side, letter in ((1, 'L'), (-1, 'R')):
            mark = f'{end[0]}{letter}'
            hub = Vector((side * rx01.TRACK / 2, -axle, rx01.AXLE_HEIGHT))
            copy('wheel_0', f'Wheel{mark}', f'{end}Wheels', hub, side)
            copy(f'hub_{end.lower()}', f'Brake{mark}', 'Brakes', hub, side)
            for name in tiziu.LINKS:
                stop, start = (Vector((side * x, -l, z)) for x, l, z in tiziu.LINKS[name])
                o = copy(name, f'{name.capitalize()}{mark}', f'{end}Suspension', hub + start, side)
                o.rotation_mode = 'QUATERNION'
                o.rotation_quaternion = (stop - start).to_track_quat('-Z', 'X')


preview.VIEWS.update({
    'front34': ((3.7, -5.0, 1.75), (0.0, -0.05, 0.70), 50), 'rear34': ((-3.8, 4.9, 1.95), (0, 0.1, 0.72), 50),
    'side': ((9, 0, 0.8), (0, 0, 0.8), None), 'garage': ((3.3, -4.9, 1.35), (0.0, -0.05, 0.72), 50),
    'nose': ((1.9, -3.6, 1.15), (0.25, -1.6, 0.6), 60), 'tail': ((2.0, 3.4, 1.3), (0.3, 1.6, 0.8), 60),
    'eyes': ((0.36, 0.14, 1.185), (0.30, -0.8, 1.02), 17), 'seats': ((0.0, -0.43, 1.25), (0.0, 0.7, 0.80), 16),
    'passenger': ((-0.45, 0.25, 1.27), (0.25, -0.55, 0.84), 17), 'door': ((2.6, -1.0, 1.0), (0.7, -0.2, 0.8), 45),
})

if __name__ == '__main__':
    options = sys.argv[1:]
    made = scene()
    print('triangles:', triangles(made))
    if options[:1] == ['--views']:
        assemble(made)
        preview.studio()
        for view in options[2:]:
            preview.render(view, options[1], *preview.QUALITY)
    else:
        folder = Path(options[0]) if options else export.OUTPUT
        export.write([name for name in made if name not in CABIN], folder / 'rx-01.glb')
        export.write(CABIN, folder / 'rx-01-cabin.glb')
        assemble(made)
        (folder / 'source').mkdir(exist_ok=True)
        file = folder / 'source/rx-01.blend'
        bpy.ops.file.pack_all()
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(file), compress=True)
        print(f'{file.name}: {file.stat().st_size / 1e6:.2f} MB')
